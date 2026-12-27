import { expect, it } from "vitest";
import workflow from "../../n8n/vidyutgo.json";

// Execute the exported Code node with the same input shape as the Webhook.
const code = workflow.nodes.find(node => node.name === "Classify")!.parameters.jsCode!;
const run = new Function("$input", code);

it.each([
  ["Can I reserve a slot for my scooter?", "Charging"],
  ["What are the off-peak rates per unit?", "Pricing"],
  ["My payment failed but I was charged twice.", "Support"],
  ["xyz", "Support"],
  ["", "Invalid"],
  ["x".repeat(501), "Invalid"],
  [null, "Invalid"],
])("classifies dummy message %#", (message, category) => {
  const first = () => ({ json: { body: { message } } });
  expect(run({ first })).toEqual([{ json: { category } }]);
});
