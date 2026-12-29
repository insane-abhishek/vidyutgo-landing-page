import pg from "pg";

export function postgresDatabase(connectionString) {
  // Use the Supabase IPv4 session pooler. Do not allow URL options to override TLS.
  const url = new URL(connectionString);
  if (url.protocol !== "postgresql:" || !url.hostname.endsWith(".pooler.supabase.com") ||
      !/^vidyut_api\.[a-z0-9]+$/.test(url.username) || !url.password ||
      url.port !== "5432" || url.pathname !== "/postgres" || url.search || url.hash) {
    throw new Error("Expected a dedicated vidyut_api Supabase session pooler URL.");
  }
  const pool = new pg.Pool({
    connectionString, max: 3, ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000,
  });
  pool.on("error", error => console.error("Database connection failed:", error.code));

  // Each request uses a single connection until commit/rollback. SET LOCAL
  // identity, role and schema cannot leak into the next borrower's session.
  async function transaction(action) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL search_path TO pg_catalog, vidyutgo");
      const query = (sql, params) => client.query(sql, params);
      const result = await action({ query, exec: query });
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { discard = true; }
      throw error;
    } finally {
      client.release(discard);
    }
  }
  return {
    transaction,
    query: (sql, params) => transaction(tx => tx.query(sql, params)),
    close: () => pool.end(),
  };
}
