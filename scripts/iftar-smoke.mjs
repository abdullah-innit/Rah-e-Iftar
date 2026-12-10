// Run only against the development preview and its database: node scripts/iftar-smoke.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(new URL("../lib/db/package.json", import.meta.url));
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const base = "http://localhost/api";
const fixtureIds = [];

function browser() {
  let cookie;
  return async (path, method = "GET", data) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(data ? { "Content-Type": "application/json" } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const payload = await response.json();
    return { status: response.status, payload };
  };
}

const a = browser(), b = browser();
function expect(result, status) {
  assert.equal(result.status, status, result.payload?.error);
  return result.payload;
}

try {
  expect(await a("/demo/listings"), 200);
  expect(await b("/demo/listings"), 200);
  const [provider, otherProvider] = expect(await a("/demo/providers"), 200);
  const id = provider.id;
  const path = `/demo/providers/${id}`;
  const fixture = {
    organisation: provider.name, title: `Automated test ${randomUUID()}`,
    description: "Temporary test Iftar meal.", address: "Temporary demo address, Islamabad", area: "Test area",
    quantity: 1, deadline: new Date(Date.now() + 3_600_000).toISOString(), published: false,
    latitude: null, longitude: null,
  };
  async function createDraft(input) {
    const meal = expect(await a(`${path}/listings`, "POST", input), 201);
    fixtureIds.push(meal.id);
    return meal;
  }

  const meal = await createDraft(fixture);
  const otherListing = await createDraft({ ...fixture, title: `${fixture.title} (other)` });
  const impactBefore = expect(await a("/impact"), 200);
  assert(!expect(await a("/demo/listings"), 200).some((m) => m.id === meal.id));
  expect(await a(`/demo/providers/${otherProvider.id}/listings/${meal.id}`, "PUT", fixture), 404);
  expect(await a(`${path}/listings/${meal.id}`, "PUT", { ...fixture, published: true }), 200);
  assert.deepEqual(expect(await a("/impact"), 200), impactBefore);
  assert(!expect(await a("/listings"), 200).some((m) => m.id === meal.id));
  assert(expect(await a("/demo/listings"), 200).some((m) => m.id === meal.id));
  expect(await a("/reservations", "POST", { listingId: meal.id }), 404);
  for (const [route, method, body] of [
    ["/provider/access", "GET"], ["/provider/access", "POST", { organisation: "Fixture", details: "Example review details" }],
    ["/provider", "GET"], ["/provider/listings", "POST", fixture], [ `/provider/listings/${meal.id}`, "PUT", fixture],
    ["/provider/verify", "POST", { listingId: meal.id, code: "123456" }],
    ["/provider/collect", "POST", { listingId: meal.id, code: "123456" }],
  ]) expect(await a(route, method, body), 401);

  const reserve = (session) => session("/demo/reservations", "POST", { listingId: meal.id });
  const race = await Promise.all([reserve(a), reserve(b)]);
  assert.deepEqual(race.map((result) => result.status).sort(), [201, 409]);
  const winner = race[0].status === 201 ? a : b;
  const loser = winner === a ? b : a;
  const first = race.find((result) => result.status === 201).payload;
  assert.match(first.code, /^\d{6}$/);
  assert.equal(expect(await winner("/demo/reservations"), 200)[0].code, first.code);
  assert(!expect(await loser("/demo/reservations"), 200).some((r) => r.id === first.id));
  expect(await loser(`/demo/reservations/${first.id}/cancel`, "POST"), 404);
  assert(!expect(await winner("/reservations"), 200).some((r) => r.id === first.id));
  expect(await winner(`/reservations/${first.id}/cancel`, "POST"), 404);
  assert.deepEqual(expect(await a("/impact"), 200), impactBefore);
  const availability = async () => expect(await a("/demo/listings"), 200).find((m) => m.id === meal.id).available;
  assert.equal(await availability(), 0);
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal(expect(await winner(`/demo/reservations/${first.id}/cancel`, "POST"), 200).status, "CANCELLED");
  }
  assert.equal(await availability(), 1);

  const expired = expect(await reserve(loser), 201);
  await pool.query("UPDATE iftar_reservations SET expires_at = now() - interval '1 second' WHERE id = $1 AND listing_id = $2", [expired.id, meal.id]);
  assert.equal(expect(await loser("/demo/reservations"), 200)[0].status, "EXPIRED");
  const pickup = (reservation) => ({ listingId: meal.id, code: reservation.code });
  assert.match(expect(await a(`${path}/verify`, "POST", pickup(expired)), 409).error, /expired/i);
  assert.equal(await availability(), 1);

  const active = expect(await reserve(winner), 201);
  assert.equal(new Set([first.code, expired.code, active.code]).size, 3);
  const details = expect(await a(path), 200).reservations.find((r) => r.id === active.id);
  assert.equal(details.status, "RESERVED");
  assert.equal(details.code, undefined);
  expect(await a(`${path}/verify`, "POST", { ...pickup(active), code: "nope" }), 400);
  const wrongCode = String((Number(active.code) + 1) % 1_000_000).padStart(6, "0");
  expect(await a(`${path}/verify`, "POST", { ...pickup(active), code: wrongCode }), 404);
  expect(await a(`/demo/providers/${otherProvider.id}/verify`, "POST", pickup(active)), 404);
  expect(await a(`${path}/verify`, "POST", { ...pickup(active), listingId: otherListing.id }), 404);
  assert.equal(expect(await a(`${path}/verify`, "POST", pickup(active)), 200).status, "RESERVED");
  assert.equal(expect(await winner("/demo/reservations"), 200)[0].status, "RESERVED");

  const collected = await Promise.all([
    a(`${path}/collect`, "POST", pickup(active)),
    b(`${path}/collect`, "POST", pickup(active)),
  ]);
  assert.deepEqual(collected.map((result) => result.status).sort(), [200, 409]);
  assert.match(expect(await a(`${path}/verify`, "POST", pickup(active)), 409).error, /already been used/i);
  assert.equal(expect(await winner("/demo/reservations"), 200)[0].status, "COLLECTED");
  assert.equal(await availability(), 0);
  assert.deepEqual(expect(await a("/impact"), 200), impactBefore);
  console.log("Passed: draft and publish, live authorization, demo isolation from discovery and impact, last-meal race, browser isolation, idempotent cancellation, expiry, provider/point scope, verification, and concurrent pickup.");
} finally {
  if (fixtureIds.length) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM iftar_reservations WHERE listing_id = ANY($1::uuid[])", [fixtureIds]);
      await client.query("DELETE FROM iftar_listings WHERE id = ANY($1::uuid[])", [fixtureIds]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  await pool.end();
}
