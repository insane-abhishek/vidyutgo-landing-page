import { createApp } from "./api.mjs";
import { postgresDatabase } from "./postgres.mjs";
import { asMember } from "./database.mjs";

const { APP_ORIGIN: origin, GATEWAY_SECRET: secret, DATABASE_URL, PORT } = process.env;
if (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || !secret || secret.length < 32 || !DATABASE_URL) {
  throw new Error("Set APP_ORIGIN, GATEWAY_SECRET and DATABASE_URL in Render.");
}
try {
  const db = postgresDatabase(DATABASE_URL);
  await db.query("SELECT digest FROM sessions LIMIT 0");
  await asMember(db, "00000000-0000-0000-0000-000000000000", tx =>
    tx.query("SELECT id FROM vehicles LIMIT 0"));
  const server = createApp(db, { origin, secret }).listen(Number(PORT || 10000), "0.0.0.0");
  process.once("SIGTERM", () => server.close(() => db.close()));
} catch (error) {
  console.error("Hosted database startup failed. Check credentials, TLS and schema.", error.code ?? error.name);
  process.exit(1);
}
