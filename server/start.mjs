import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { openDatabase } from "./database.mjs";
import { createApp } from "./api.mjs";

const dir = join(homedir(), ".vidyutgo");
await mkdir(dir, { recursive: true, mode: 0o700 });
const db = await openDatabase(join(dir, "market-dev"));
const server = createApp(db).listen(8787, "127.0.0.1", () => {
  console.log("VidyutGo API ready on http://127.0.0.1:8787");
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => db.close()));
}
