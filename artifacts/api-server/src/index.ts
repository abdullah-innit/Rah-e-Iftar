import app from "./app";
import { logger } from "./lib/logger";
import { seedIftarDemo } from "./lib/iftar-demo";
import { expireReservations } from "./lib/iftar-store";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

try {
  await seedIftarDemo();
  await expireReservations();
} catch (err) {
  logger.error({ err }, "Could not initialize Raah-e-Iftar");
  process.exit(1);
}

setInterval(() => {
  void expireReservations().catch((err: unknown) => logger.error({ err }, "Could not update expired Iftar reservations"));
}, 30_000).unref();

app.listen(port, "0.0.0.0", (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
