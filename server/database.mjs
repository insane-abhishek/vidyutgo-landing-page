import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";

export async function openDatabase(path) {
  const db = new PGlite(path);
  const directory = new URL("./migrations/", import.meta.url);
  try {
    await db.exec("CREATE TABLE IF NOT EXISTS migrations (filename text PRIMARY KEY)");
    for (const file of (await readdir(directory)).sort()) {
      if (!file.endsWith(".sql")) continue;
      const applied = await db.query("SELECT 1 FROM migrations WHERE filename=$1", [file]);
      if (applied.rows.length) continue;
      const sql = await readFile(new URL(file, directory), "utf8");
      await db.transaction(async tx => {
        await tx.exec(sql);
        await tx.query("INSERT INTO migrations VALUES ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}

export function asMember(db, id, action) {
  return db.transaction(async tx => {
    await tx.exec("SET LOCAL ROLE market_member");
    await tx.query("SELECT set_config('market.uid', $1, true)", [id]);
    return action(tx);
  });
}

// Called only by the local operator with the API stopped. No HTTP equivalent.
export function setReviewer(db, id, enabled) {
  return db.transaction(async tx => {
    const result = await tx.query(
      "UPDATE profiles SET can_review=$2 WHERE id=$1 AND NOT can_host RETURNING id", [id, enabled]);
    if (!result.rows.length) throw new Error("An existing non-host account is required.");
    await tx.query("DELETE FROM sessions WHERE account_id=$1", [id]);
  });
}
