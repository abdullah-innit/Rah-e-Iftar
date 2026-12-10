import { randomInt } from "node:crypto";
import { pool } from "@workspace/db";
import type { IftarListing, IftarReservation } from "@workspace/db";
import type { Impact, Provider } from "@workspace/api-zod";

type DeadlineInput = Omit<IftarListing, "id" | "providerId" | "createdAt" | "updatedAt" | "firstPublishedAt">;
type Listing = DeadlineInput & { id: string; providerId: string; available: number; demo: boolean };
type Reservation = Pick<IftarReservation, "id" | "listingId" | "code" | "status" | "createdAt"> & {
  title: string; deadline: Date; organisation: string; address: string; demo: boolean;
};
const connect = () => pool.connect();
type Client = Awaited<ReturnType<typeof connect>>;
export type ProviderScope = Provider & { demo: boolean };

export class IftarError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function transaction<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = await connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Only collected meals and unexpired reservations consume stock.
// Stock is calculated, not incremented/decremented by competing processes.
const inStockCount = `
  SELECT count(*)::int
  FROM iftar_reservations r
  WHERE r.listing_id = l.id AND
    (r.status = 'COLLECTED' OR (r.status = 'RESERVED' AND r.expires_at > statement_timestamp()))
`;
const listingQuery = `
  SELECT l.id, l.provider_id AS "providerId", l.organisation, l.title, l.address, l.area,
    l.description, l.latitude, l.longitude, l.quantity, l.deadline, l.published, p.demo,
    l.quantity - (${inStockCount}) AS available
  FROM iftar_listings l JOIN iftar_providers p ON p.id = l.provider_id
`;
const reservationQuery = `
  SELECT r.id, r.listing_id AS "listingId", r.code, r.created_at AS "createdAt",
    CASE WHEN r.status = 'RESERVED' AND r.expires_at <= statement_timestamp() THEN 'EXPIRED'
      ELSE r.status END AS status, r.expires_at AS deadline,
    l.title, l.organisation, l.address, p.demo
  FROM iftar_reservations r
  JOIN iftar_listings l ON l.id = r.listing_id
  JOIN iftar_providers p ON p.id = l.provider_id
`;

export async function listMeals(demo: boolean) {
  return (await pool.query<Listing>(`${listingQuery}
    WHERE p.demo = $1 AND l.published AND l.deadline > statement_timestamp()
    ORDER BY l.deadline, l.id`, [demo])).rows;
}

export async function myReservations(browserKey: string, demo: boolean) {
  return (await pool.query<Reservation>(`${reservationQuery}
    WHERE r.browser_key = $1 AND p.demo = $2 ORDER BY r.created_at DESC`, [browserKey, demo])).rows;
}

export async function demoProviders() {
  return (await pool.query<Provider>("SELECT id, name FROM iftar_providers WHERE demo ORDER BY name")).rows;
}

export async function requireDemoProvider(providerId: string) {
  const provider = (await pool.query<ProviderScope>(
    "SELECT id, name, demo FROM iftar_providers WHERE id = $1 AND demo", [providerId],
  )).rows[0];
  if (!provider) throw new IftarError(404, "Demo provider not found.");
  return provider;
}

export async function providerDashboard({ id, name, demo }: ProviderScope) {
  const [listings, reservations] = await Promise.all([
    pool.query<Listing>(`${listingQuery} WHERE p.id = $1 AND p.demo = $2 ORDER BY l.created_at DESC, l.title`, [id, demo]),
    pool.query<Reservation>(`${reservationQuery} WHERE p.id = $1 AND p.demo = $2 ORDER BY r.created_at DESC`, [id, demo]),
  ]);
  // Provider lists deliberately never contain pickup codes.
  return {
    provider: { id, name },
    listings: listings.rows,
    reservations: reservations.rows.map(providerReservation),
  };
}

function providerReservation({ id, listingId, title, status, createdAt, deadline }: Reservation) {
  return { id, listingId, title, status, createdAt, deadline };
}

export async function impact() {
  return (await pool.query<Impact>(`
    WITH real_listings AS (
      SELECT l.* FROM iftar_listings l JOIN iftar_providers p ON p.id = l.provider_id WHERE NOT p.demo
    ), real_reservations AS (
      SELECT r.status, r.expires_at FROM iftar_reservations r JOIN real_listings l ON l.id = r.listing_id
    ), open_listings AS (
      SELECT l.provider_id, lower(l.address) AS address, l.quantity - (${inStockCount}) AS available
      FROM real_listings l WHERE l.published AND l.deadline > statement_timestamp()
    )
    SELECT
      (SELECT coalesce(sum(quantity), 0)::int FROM real_listings WHERE first_published_at IS NOT NULL) AS published,
      (SELECT count(*)::int FROM real_reservations WHERE status = 'RESERVED' AND expires_at > statement_timestamp()) AS reserved,
      (SELECT count(*)::int FROM real_reservations WHERE status = 'COLLECTED') AS collected,
      (SELECT coalesce(sum(available), 0)::int FROM open_listings) AS available,
      (SELECT count(DISTINCT (provider_id, address))::int FROM open_listings) AS "activePoints"
  `)).rows[0];
}

export async function reserveMeal(id: string, browserKey: string, demo: boolean) {
  return transaction(async (client) => {
    // Serialize claims and provider edits on this listing. Count stock after obtaining the lock.
    const locked = await client.query(`
      SELECT l.id FROM iftar_listings l JOIN iftar_providers p ON p.id = l.provider_id
      WHERE l.id = $1 AND p.demo = $2 FOR UPDATE OF l`, [id, demo]);
    if (!locked.rowCount) throw new IftarError(404, "Meal listing not found.");
    const active = (await client.query<Reservation>(`${reservationQuery}
      WHERE r.listing_id = $1 AND r.browser_key = $2
        AND r.status = 'RESERVED' AND r.expires_at > statement_timestamp()`, [id, browserKey])).rows[0];
    if (active) throw new IftarError(409, "You already have a reservation for this listing. Find it in My Reservations.");
    const listing = (await client.query<Listing>(`${listingQuery}
      WHERE l.id = $1 AND l.published AND l.deadline > statement_timestamp()`, [id])).rows[0];
    if (!listing) throw new IftarError(409, "This listing is no longer accepting reservations.");
    if (listing.available < 1) throw new IftarError(409, "No meals are left at this pickup location.");

    for (let attempt = 0; attempt < 12; attempt++) {
      const code = String(randomInt(1_000_000)).padStart(6, "0");
      const result = await client.query<Pick<IftarReservation, "id" | "createdAt">>(`
        INSERT INTO iftar_reservations (listing_id, browser_key, code, expires_at)
        SELECT $1, $2, $3, l.deadline FROM iftar_listings l
        WHERE l.id = $1 AND l.deadline > statement_timestamp()
        ON CONFLICT (code) DO NOTHING
        RETURNING id, created_at AS "createdAt"
      `, [id, browserKey, code]);
      const reservation = result.rows[0];
      if (reservation) {
        const { title, organisation, address, demo, deadline } = listing;
        return { ...reservation, title, organisation, address, demo, deadline, code, listingId: id, status: "RESERVED" };
      }
      if (listing.deadline.getTime() <= Date.now()) throw new IftarError(409, "The collection deadline has passed.");
    }
    throw new IftarError(503, "Couldn't generate a pickup code. Please try again.");
  });
}

export async function cancelReservation(id: string, browserKey: string, demo: boolean) {
  return transaction(async (client) => {
    const updated = await client.query(`
      UPDATE iftar_reservations r SET status = 'CANCELLED', updated_at = clock_timestamp()
      FROM iftar_listings l JOIN iftar_providers p ON p.id = l.provider_id
      WHERE r.id = $1 AND r.browser_key = $2 AND r.listing_id = l.id AND p.demo = $3
        AND r.status = 'RESERVED' AND r.expires_at > clock_timestamp()
    `, [id, browserKey, demo]);
    const reservation = (await client.query<Reservation>(
      `${reservationQuery} WHERE r.id = $1 AND r.browser_key = $2 AND p.demo = $3`, [id, browserKey, demo],
    )).rows[0];
    if (!reservation) throw new IftarError(404, "Reservation not found in this browser.");
    if (!updated.rowCount && reservation.status !== "CANCELLED") {
      throw new IftarError(409, "Only an active reservation can be cancelled.");
    }
    return reservation;
  });
}

export async function saveMeal(provider: ProviderScope, input: DeadlineInput, id?: string) {
  const { id: providerId, demo, name } = provider;
  const { title, address, area, description, quantity, deadline, published, latitude, longitude } = input;
  const organisation = demo ? input.organisation : name;
  const values = [organisation, title, address, area, description, quantity, deadline, published, latitude, longitude, providerId];
  return transaction(async (client) => {
    let listingId = id;
    if (!id) {
      listingId = (await client.query<{ id: string }>(`
        INSERT INTO iftar_listings (organisation, title, address, area, description, quantity,
          deadline, published, latitude, longitude, provider_id, first_published_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,CASE WHEN $8 THEN now() END)
        RETURNING id`, values)).rows[0]?.id;
    } else {
      const locked = await client.query(
        "SELECT id FROM iftar_listings WHERE id = $1 AND provider_id = $2 FOR UPDATE", [id, providerId],
      );
      if (!locked.rowCount) throw new IftarError(404, "Listing not found for this provider.");
      const existing = (await client.query<Listing>(`${listingQuery} WHERE l.id = $1`, [id])).rows[0]!;
      if (quantity < existing.quantity - existing.available) {
        throw new IftarError(409, "Quantity cannot be lower than the number of meals reserved or collected.");
      }
      const commitment = (await client.query<{ deadline: Date | null }>(`
        SELECT max(expires_at) AS deadline FROM iftar_reservations
        WHERE listing_id = $1 AND status = 'RESERVED' AND expires_at > statement_timestamp()
      `, [id])).rows[0]?.deadline;
      if (commitment && (deadline < commitment || address !== existing.address || area !== existing.area ||
        latitude !== existing.latitude || longitude !== existing.longitude)) {
        throw new IftarError(409, "Keep the same pickup location and original deadline while reservations are active.");
      }
      await client.query(`
        UPDATE iftar_listings SET organisation=$1, title=$2, address=$3, area=$4, description=$5,
          quantity=$6, deadline=$7, published=$8, latitude=$9, longitude=$10, updated_at=now(),
          first_published_at=coalesce(first_published_at, CASE WHEN $8 THEN now() END)
        WHERE provider_id = $11 AND id = $12
      `, [...values, id]);
    }
    return (await client.query<Listing>(`${listingQuery} WHERE l.id = $1`, [listingId])).rows[0];
  });
}

export async function pickup(provider: ProviderScope, listingId: string, code: string, confirm: boolean) {
  return transaction(async (client) => {
    // The selected distribution point must match the reservation, even if the provider owns multiple.
    const match = (await client.query<Reservation>(`${reservationQuery}
      WHERE p.id = $1 AND l.id = $2 AND r.code = $3 AND p.demo = $4
      ${confirm ? "FOR UPDATE OF r" : ""}`, [provider.id, listingId, code, provider.demo])).rows[0];
    if (!match) throw new IftarError(404, "That pickup code is not valid at this distribution point.");
    if (match.status === "EXPIRED") throw new IftarError(409, "This pickup code has expired.");
    if (match.status === "COLLECTED") throw new IftarError(409, "This pickup code has already been used.");
    if (match.status === "CANCELLED") throw new IftarError(409, "This reservation was cancelled.");
    if (confirm) {
      const updated = await client.query(`
        UPDATE iftar_reservations SET status = 'COLLECTED',
          collected_at = clock_timestamp(), updated_at = clock_timestamp()
        WHERE id = $1 AND status = 'RESERVED' AND expires_at > clock_timestamp()
      `, [match.id]);
      if (!updated.rowCount) throw new IftarError(409, "This pickup code has expired.");
      match.status = "COLLECTED";
    }
    return providerReservation(match);
  });
}

export async function expireReservations() {
  await pool.query(`
    UPDATE iftar_reservations SET status = 'EXPIRED', updated_at = statement_timestamp()
    WHERE status = 'RESERVED' AND expires_at <= statement_timestamp()
  `);
}
