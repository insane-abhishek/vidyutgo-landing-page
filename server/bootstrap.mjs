import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// One-time bootstrap for a NEW database. Never alter Supabase's shared public schema.
export async function bootstrapSql() {
  const migrations = await Promise.all(["001_market", "002_review", "003_driver", "004_discovery"].map(
    file => readFile(new URL(`./migrations/${file}.sql`, import.meta.url), "utf8")));
  const schema = hostedSchema(migrations.join("\n"));
  return `BEGIN;
CREATE SCHEMA vidyutgo;
REVOKE ALL ON SCHEMA vidyutgo FROM PUBLIC;
SET LOCAL search_path = vidyutgo;
${schema}
${runtimeSql}`;
}

function hostedSchema(sql) {
  return sql
    .replace("REVOKE CREATE ON SCHEMA public FROM PUBLIC;", "")
    .replaceAll("pg_catalog, public", "pg_catalog, vidyutgo")
    .replaceAll("public.", "vidyutgo.")
    .replace("NOLOGIN NOSUPERUSER NOBYPASSRLS", "NOLOGIN");

}
const runtimeSql = `
CREATE ROLE vidyut_api LOGIN NOINHERIT;
GRANT market_member TO vidyut_api;
GRANT USAGE ON SCHEMA vidyutgo TO vidyut_api, market_member;

-- The runtime authenticates accounts and provisions profiles. It must switch
-- to market_member inside a transaction for all member-owned rows.
GRANT SELECT, INSERT ON accounts TO vidyut_api;
GRANT SELECT, INSERT, DELETE ON sessions TO vidyut_api;
GRANT INSERT(id, name, can_host) ON profiles TO vidyut_api;
CREATE POLICY authenticate ON accounts FOR SELECT TO vidyut_api USING (true);
CREATE POLICY register ON accounts FOR INSERT TO vidyut_api WITH CHECK (true);
CREATE POLICY manage_sessions ON sessions TO vidyut_api USING (true) WITH CHECK (true);
CREATE POLICY register_profile ON profiles FOR INSERT TO vidyut_api WITH CHECK (NOT can_review);

-- Generate a password inside PostgreSQL; no credentials are embedded in this file.
CREATE TEMP TABLE setup_result(password text) ON COMMIT DROP;
INSERT INTO setup_result VALUES (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
DO $setup$
BEGIN
  EXECUTE format('ALTER ROLE vidyut_api PASSWORD %L', (SELECT password FROM setup_result));
END $setup$;
SELECT password AS render_database_password FROM pg_temp.setup_result;
COMMIT;
`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL("../supabase-setup.sql", import.meta.url), await bootstrapSql());
  const sql = await readFile(new URL("./migrations/004_discovery.sql", import.meta.url), "utf8");
  await writeFile(new URL("../supabase-discovery.sql", import.meta.url),
    `BEGIN;\nSET LOCAL search_path = vidyutgo;\n${hostedSchema(sql)}\nCOMMIT;\n`);
}
