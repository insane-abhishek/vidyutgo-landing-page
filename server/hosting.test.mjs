import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { bootstrapSql } from "./bootstrap.mjs";
import { createApp } from "./api.mjs";
import { postgresDatabase } from "./postgres.mjs";
import gateway from "../api/gateway.js";
import enquiry from "../api/enquiry.js";

test("hosted mode rejects privileged or insecure connection strings", () => {
  for (const url of [
    "postgresql://postgres.project:test@host.pooler.supabase.com:5432/postgres",
    "postgresql://vidyut_api.project:test@host.pooler.supabase.com:5432/postgres?sslmode=disable",
    "postgresql://vidyut_api.project:test@example.com:5432/postgres",
  ]) assert.throws(() => postgresDatabase(url));
});

test("Supabase bootstrap and hosted gateway with a local PostgreSQL engine", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await bootstrapSql());
  await db.exec("SET SESSION AUTHORIZATION vidyut_api; SET search_path = pg_catalog, vidyutgo");
  await assert.rejects(db.query("SELECT * FROM listings"), { code: "42501" });
  await assert.rejects(db.query("UPDATE profiles SET can_review=true"), { code: "42501" });
  const origin = "https://test.vercel.app";
  const secret = randomUUID();
  const backend = createApp(db, { origin, secret }).listen(0, "127.0.0.1");
  const frontend = express().use(express.json()).all("/api/gateway", gateway).post("/api/enquiry", enquiry)
    .listen(0, "127.0.0.1");
  await Promise.all([once(backend, "listening"), once(frontend, "listening")]);
  t.after(() => { backend.close(); frontend.close(); });
  const render = `http://127.0.0.1:${backend.address().port}`;
  const vercel = `http://127.0.0.1:${frontend.address().port}`;
  const send = globalThis.fetch;
  process.env.RENDER_API_ORIGIN = "https://test.onrender.com";
  process.env.GATEWAY_SECRET = secret;
  t.mock.method(globalThis, "fetch", (url, options) => {
    assert.ok(url.startsWith("https://test.onrender.com/api/market/"));
    return send(url.replace(process.env.RENDER_API_ORIGIN, render), options);
  });
  assert.equal((await send(`${render}/api/market/me`)).status, 403);
  const headers = { "content-type": "application/json", origin, host: "test.vercel.app" };
  // Node fetch controls Host. Use HTTP for the simulated Vercel request.
  const { request } = await import("node:http");
  async function call(endpoint, body, method = body ? "POST" : "GET", extra = {}) {
    return new Promise((resolve, reject) => {
      const req = request(`${vercel}/api/gateway?endpoint=${encodeURIComponent(endpoint)}`,
        { method, headers: { ...headers, ...extra } }, res => {
          let data = "";
          res.on("data", chunk => { data += chunk; });
          res.on("end", () => resolve({ status: res.statusCode, cookie: res.headers["set-cookie"]?.[0], data: JSON.parse(data) }));
        });
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  }
  const credentials = { email: "host@example.test", password: randomUUID() };
  assert.equal((await call("login", credentials, "POST", { origin: "https://other.example" })).status, 403);
  assert.equal((await call("../healthz")).status, 404);
  const signup = await call("signup", { ...credentials, name: "Tester", host: true });
  assert.equal(signup.status, 200);
  assert.match(signup.cookie, /Path=\/api\/gateway;.*HttpOnly; Secure; SameSite=Strict/);
  headers.cookie = signup.cookie.split(";")[0];
  assert.equal((await call("me")).data.name, "Tester");
  assert.deepEqual((await call("discovery")).data, []);
  const listing = await call("listings", {
    title: "Test unit", city: "Pune", site: "Home", connector: "CCS2", power: 12, price: 9,
  });
  assert.equal(listing.status, 201);
  assert.equal((await call(`listings/${listing.data.id}/submit`, {})).data.status, "pending");
  assert.equal((await call(`listings/${listing.data.id}/visibility`, { discoverable: true }, "PUT")).status, 404);
  assert.equal((await call("reviews")).status, 403);
  assert.equal((await call("logout", {})).status, 200);
  assert.equal((await call("me")).status, 401);
  assert.equal((await call("login", credentials)).status, 200);
  const result = await send(`${vercel}/api/enquiry`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "How much does charging cost per kWh?" }),
  });
  assert.deepEqual(await result.json(), { category: "Pricing" });
});
