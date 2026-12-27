import assert from "node:assert/strict";
import { test } from "node:test";

for (const [message, category] of [
  ["Is there a nearby station with a fast charger?", "Charging"],
  ["How much does a session cost per kWh?", "Pricing"],
  ["My app login failed and I need help.", "Support"],
  ["  ", null],
]) {
  test(category ?? "Reject blank input", async () => {
    const response = await fetch("http://127.0.0.1:8080/api/enquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, category ? 200 : 400);
    if (category) assert.deepEqual(await response.json(), { category });
  });
}
