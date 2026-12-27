import express from "express";
import { rateLimit } from "express-rate-limit";
import { parse } from "cookie";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { asMember } from "./database.mjs";

const derive = promisify(scrypt);
const random = () => randomBytes(32).toString("hex");
const digest = token => createHash("sha256").update(token).digest("hex");
const hash = (password, salt) => derive(password, salt, 64, {
  N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024,
});
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(128),
}).strict();
const signup = credentials.extend({
  name: z.string().trim().min(1).max(60),
  host: z.boolean(),
});
const listing = z.object({
  title: z.string().trim().min(2).max(64),
  city: z.string().trim().min(2).max(50).regex(/^[\p{L}\p{M} .'-]+$/u),
  site: z.enum(["Home", "Workplace"]),
  connector: z.enum(["Type 2", "CCS2", "CHAdeMO", "Bharat AC-001"]),
  power: z.number().min(0.1).max(500).multipleOf(0.01),
  price: z.number().min(0).max(999).multipleOf(0.01),
}).strict();
const base = "/api/market";
const cookie = { path: base, httpOnly: true, sameSite: "strict" };
const reject = (res, status, error) => res.status(status).json({ error });

export function createApp(db) {
  const app = express();
  app.disable("x-powered-by");
  const api = express.Router();
  app.use(base, api);
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && (req.get("Origin") !== "http://127.0.0.1:8080" ||
        !req.is("application/json"))) {
      return reject(res, 403, "Use the local VidyutGo app.");
    }
    req.sessionDigest = digest(parse(req.headers.cookie || "").vg_session || "");
    next();
  }, express.json({ limit: "8kb" }));

  api.post(["/signup", "/login"], rateLimit({
    windowMs: 60000, limit: 12, message: { error: "Too many attempts. Try again in a minute." },
  }), async (req, res) => {
    const registering = req.path === "/signup";
    const data = (registering ? signup : credentials).parse(req.body);
    let id;
    if (registering) {
      const salt = random();
      const encoded = `${salt}:${(await hash(data.password, salt)).toString("hex")}`;
      id = await db.transaction(async tx => {
        const { rows } = await tx.query(
          "INSERT INTO accounts(email,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id",
          [data.email, encoded]);
        if (!rows.length) return null;
        await tx.query("INSERT INTO profiles(id,name,can_host) VALUES ($1,$2,$3)",
          [rows[0].id, data.name, data.host]);
        return rows[0].id;
      });
      if (!id) return reject(res, 409, "Email already registered. Please sign in.");
    } else {
      const { rows: [account] } = await db.query("SELECT id,password_hash FROM accounts WHERE email=$1", [data.email]);
      const [salt, expected] = account?.password_hash.split(":") ?? [random()];
      const actual = await hash(data.password, salt);
      if (!account || !timingSafeEqual(actual, Buffer.from(expected, "hex"))) {
        return reject(res, 401, "Incorrect email or password.");
      }
      id = account.id;
    }
    const token = random();
    await db.query("DELETE FROM sessions WHERE expires_at <= now() OR digest=$1", [req.sessionDigest]);
    await db.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '7 days')", [digest(token), id]);
    res.cookie("vg_session", token, { ...cookie, maxAge: 604800000 }).json({ ok: true });
  });

  api.post("/logout", async (req, res) => {
    await db.query("DELETE FROM sessions WHERE digest=$1", [req.sessionDigest]);
    res.clearCookie("vg_session", cookie).json({ ok: true });
  });

  api.use(async (req, res, next) => {
    const { rows: [session] } = await db.query(
      "SELECT account_id FROM sessions WHERE digest=$1 AND expires_at>now()", [req.sessionDigest]);
    if (!session) return reject(res, 401, "Sign in to continue.");
    req.uid = session.account_id;
    req.profile = await asMember(db, req.uid, async tx =>
      (await tx.query("SELECT id,name,can_drive,can_host,can_review FROM profiles")).rows[0]);
    if (!req.profile) return reject(res, 403, "Profile unavailable.");
    next();
  });
  api.get("/me", (req, res) => res.json(req.profile));
  api.use("/listings", (req, res, next) => req.profile.can_host
    ? next() : reject(res, 403, "Host access required."));

  const columns = "id,title,city,site,connector,power::float8,price::float8,status,reason";
  api.post("/listings/:id/submit", async (req, res) => {
    z.object({}).strict().parse(req.body);
    const id = z.string().uuid().parse(req.params.id);
    const { rows } = await asMember(db, req.uid, tx => tx.query(
      `UPDATE listings SET status='pending'
       WHERE id=$1 AND owner_id=$2 AND status IN ('draft','rejected') RETURNING ${columns}`, [id, req.uid]));
    if (!rows.length) return reject(res, 409, "Submission unavailable. Refresh your listings.");
    res.json(rows[0]);
  });

  api.use("/reviews", (req, res, next) => req.profile.can_review
    ? next() : reject(res, 403, "Reviewer access required."));
  api.get("/reviews", async (req, res) => {
    const result = await asMember(db, req.uid, tx => tx.query("SELECT * FROM review_queue()"));
    res.json(result.rows);
  });
  api.post("/reviews/:attempt", async (req, res) => {
    const attempt = z.string().uuid().parse(req.params.attempt);
    const { decision, reason } = z.object({
      decision: z.enum(["approved", "rejected"]),
      reason: z.string().trim().min(1).max(500),
    }).strict().parse(req.body);
    const { rows } = await asMember(db, req.uid, tx => tx.query(
      "SELECT decide_review($1,$2,$3) AS reviewed", [attempt, decision, reason]));
    if (!rows[0].reviewed) return reject(res, 409, "Submission is no longer pending. Refresh the queue.");
    res.json({ ok: true });
  });
  api.get("/listings", async (req, res) => {
    const result = await asMember(db, req.uid, tx =>
      tx.query(`SELECT ${columns} FROM listings WHERE owner_id=$1 ORDER BY created_at DESC`, [req.uid]));
    res.json(result.rows);
  });
  async function save(req, res) {
    const { title, city, site, connector, power, price } = listing.parse(req.body);
    const values = [title, city, site, connector, power, price, req.uid];
    const insert = req.method === "POST";
    if (!insert) values.push(z.string().uuid().parse(req.params.id));
    const sql = insert
      ? "INSERT INTO listings(title,city,site,connector,power,price,owner_id) VALUES ($1,$2,$3,$4,$5,$6,$7)"
      : "UPDATE listings SET title=$1,city=$2,site=$3,connector=$4,power=$5,price=$6 WHERE owner_id=$7 AND id=$8 AND status <> 'pending'";
    const { rows } = await asMember(db, req.uid, tx => tx.query(`${sql} RETURNING ${columns}`, values));
    if (!rows.length) return reject(res, 404, "Listing unavailable or pending review.");
    res.status(insert ? 201 : 200).json(rows[0]);
  }
  api.post("/listings", save);
  api.put("/listings/:id", save);
  api.delete("/listings/:id", async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const { rows } = await asMember(db, req.uid, tx =>
      tx.query("DELETE FROM listings WHERE id=$1 AND owner_id=$2 RETURNING id", [id, req.uid]));
    if (!rows.length) return reject(res, 404, "Listing not found.");
    res.json({ ok: true });
  });
  app.use((error, req, res, next) => {
    if (error instanceof z.ZodError || error.status === 400 || error.status === 413) {
      return reject(res, 400, "Check the fields, lengths and numeric limits.");
    }
    console.error("API failure", error.code ?? error.name);
    reject(res, 500, "Could not complete this request.");
  });
  return app;
}
