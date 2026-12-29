import { parse } from "cookie";
import { isIP } from "node:net";

// Keep login cookies first-party. Only send VidyutGo's session to the fixed API.
export default async function gateway(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const { RENDER_API_ORIGIN: backend, GATEWAY_SECRET: secret } = process.env;
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(backend) || !secret || secret.length < 32) {
    return res.status(503).json({ error: "API not configured" });
  }
  const route = req.query.endpoint;
  if (typeof route !== "string" || !/^(me|discovery|signup|login|logout|(?:vehicles|listings|reviews)(?:\/[a-f0-9-]{36}(?:\/(?:default|submit|visibility))?)?)$/.test(route)) {
    return res.status(404).json({ error: "Unknown endpoint" });
  }
  const write = req.method !== "GET";
  if (write && (!["POST", "PUT", "DELETE"].includes(req.method) ||
      !req.headers.origin || req.headers.origin !== `https://${req.headers.host}` ||
      !/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? ""))) {
    return res.status(403).json({ error: "Request rejected" });
  }
  const token = parse(req.headers.cookie || "").vg_session;
  const ip = req.headers["x-real-ip"];
  const headers = {
    "content-type": "application/json",
    "x-gateway-secret": secret,
    "x-client-ip": isIP(ip || "") ? ip : "127.0.0.1",
  };
  if (write) headers.origin = req.headers.origin;
  if (/^[a-f0-9]{64}$/.test(token)) headers.cookie = `vg_session=${token}`;

  try {
    const upstream = await fetch(`${backend}/api/market/${route}`, {
      method: req.method, headers, redirect: "error",
      body: write ? JSON.stringify(req.body) : undefined,
      signal: AbortSignal.timeout(85000),
    });
    const data = await upstream.json();
    const cookie = upstream.headers.get("set-cookie");
    if (cookie?.startsWith("vg_session=")) res.setHeader("Set-Cookie", cookie);
    return res.status(upstream.status).json(data);
  } catch {
    return res.status(502).json({ error: "API unavailable" });
  }
}
