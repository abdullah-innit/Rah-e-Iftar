import { pool } from "@workspace/db";

const usage = `Usage:
  provider-review pending
  provider-review providers
  provider-review approve <application-id> [existing-live-provider-id]
  provider-review reject <application-id>`;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function main([command, applicationId, providerId, ...rest]: string[]) {
  if (command === "pending" && !applicationId) {
    const { rows } = await pool.query(`
      SELECT id, email, organisation, details, created_at
      FROM iftar_provider_applications WHERE status = 'PENDING' ORDER BY created_at`);
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (command === "providers" && !applicationId) {
    const { rows } = await pool.query("SELECT id, name FROM iftar_providers WHERE NOT demo ORDER BY name, id");
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (!applicationId || !uuid.test(applicationId) || rest.length ||
    (command !== "approve" && command !== "reject") ||
    (providerId && (command !== "approve" || !uuid.test(providerId)))) {
    throw new Error(usage);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [application] } = await client.query<{ organisation: string }>(`
      SELECT organisation FROM iftar_provider_applications WHERE id = $1 AND status = 'PENDING' FOR UPDATE
    `, [applicationId]);
    if (!application) throw new Error("No pending application with that ID.");
    let assigned: string | null = null;
    if (command === "approve") {
      const { rows: [provider] } = providerId
        ? await client.query<{ id: string }>("SELECT id FROM iftar_providers WHERE id = $1 AND NOT demo", [providerId])
        : await client.query<{ id: string }>(
          "INSERT INTO iftar_providers (name, demo) VALUES ($1, false) RETURNING id", [application.organisation],
        );
      if (!provider) throw new Error("The selected live provider does not exist.");
      assigned = provider.id;
    }
    await client.query(`
      UPDATE iftar_provider_applications SET status = $2, provider_id = $3, reviewed_at = now() WHERE id = $1
    `, [applicationId, assigned ? "APPROVED" : "REJECTED", assigned]);
    await client.query("COMMIT");
    console.log(assigned ? `Approved for provider ${assigned}.` : "Application rejected.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Provider review failed.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
