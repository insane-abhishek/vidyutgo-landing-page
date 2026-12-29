import { classify } from "../n8n/workflow.mjs";

export default function enquiry(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  const category = classify(req.body?.message);
  if (category === "Invalid") return res.status(400).json({ error: "Invalid enquiry" });
  return res.json({ category });
}
