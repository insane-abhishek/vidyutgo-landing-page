import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { openDatabase, setReviewer } from "./database.mjs";
import { z } from "zod";
import { createApp } from "./api.mjs";
import { createServer } from "node:http";
import { once } from "node:events";

// Reserve the API port before opening the single-process database, including
// during offline reviewer management. Never open it next to a running API.
let app;
const server = createServer((req, res) => {
  if (app) return app(req, res);
  res.writeHead(503).end();
});
server.listen(8787, "127.0.0.1");
await once(server, "listening");
const dir = join(homedir(), ".vidyutgo");
await mkdir(dir, { recursive: true, mode: 0o700 });
const db = await openDatabase(join(dir, "market-dev"));
if (process.argv.length > 2) {
  try {
    const [operation, id] = z.tuple([z.enum(["grant-review", "revoke-review"]), z.string().uuid()])
      .parse(process.argv.slice(2));
    await setReviewer(db, id, operation === "grant-review");
    console.log("Review access updated. Sign in again after restarting the API.");
  } finally {
    await db.close();
    server.close();
  }
  process.exit(0);
}
app = createApp(db);
console.log("VidyutGo API ready on http://127.0.0.1:8787");
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => db.close()));
}
