import { pool } from "@workspace/db";

// Fictional providers and illustrative map pins: these are never actual pickup locations.
const demo = [
  {
    providerId: "1d990baf-a94b-42b0-b711-a0ec9b171101",
    listingId: "4d805279-a65e-42fa-a988-27233c572901",
    organisation: "Crescent Table Kitchen",
    title: "Community Iftar Box",
    address: "Demo pickup area, F-7 Markaz, Islamabad",
    area: "F-7 Markaz",
    description: "Chana pulao, dates, fresh fruit and water in a ready-to-collect Iftar box.",
    quantity: 75, latitude: 33.7211, longitude: 73.0574, day: 1, time: "18:30",
  },
  {
    providerId: "1d990baf-a94b-42b0-b711-a0ec9b171102",
    listingId: "4d805279-a65e-42fa-a988-27233c572902",
    organisation: "Olive Lantern Initiative",
    title: "Chicken Biryani Iftar",
    address: "Demo pickup area, G-9 Markaz, Islamabad",
    area: "G-9 Markaz",
    description: "A hot chicken biryani meal with raita, dates and bottled water.",
    quantity: 50, latitude: 33.6905, longitude: 73.0325, day: 1, time: "19:00",
  },
  {
    providerId: "1d990baf-a94b-42b0-b711-a0ec9b171103",
    listingId: "4d805279-a65e-42fa-a988-27233c572903",
    organisation: "Neighbour's Dastarkhwan",
    title: "Vegetarian Iftar Meal",
    address: "Demo pickup area, F-10 Markaz, Islamabad",
    area: "F-10 Markaz",
    description: "Dal with flatbread, a small fruit chaat, dates and lemonade. Vegetarian.",
    quantity: 35, latitude: 33.6956, longitude: 73.0135, day: 2, time: "18:45",
  },
];

export async function seedIftarDemo() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const sample of demo) {
      await client.query(`
        INSERT INTO iftar_providers (id, name, demo) VALUES ($1, $2, true)
        ON CONFLICT (id) DO NOTHING
      `, [sample.providerId, sample.organisation]);
      await client.query(`
        INSERT INTO iftar_listings (id, provider_id, organisation, title, address, area, description,
          quantity, latitude, longitude, deadline, published, first_published_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
          ((((now() AT TIME ZONE 'Asia/Karachi')::date + $11::int) + $12::time) AT TIME ZONE 'Asia/Karachi'),
          true, now())
        ON CONFLICT (id) DO NOTHING
      `, [
        sample.listingId, sample.providerId, sample.organisation, sample.title, sample.address, sample.area,
        sample.description, sample.quantity, sample.latitude, sample.longitude, sample.day, sample.time,
      ]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
