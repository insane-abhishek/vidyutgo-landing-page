import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// This function is embedded verbatim in the workflow's JavaScript Code node.
export function classify(message) {
  if (typeof message !== "string" || !message.trim() || message.length > 500) return "Invalid";

  const examples = {
    Charging: [
      "Find nearby EV charging stations near me",
      "Where is the nearest fast charger",
      "Which charging points are available now",
      "Can I book a charging slot today",
      "Does this station have a CCS connector",
      "How long to charge my car battery",
      "Locate a public DC charger in Bangalore",
      "Reserve a plug for my scooter",
      "How do I start charging my vehicle",
      "Show station locations and opening hours",
    ],
    Pricing: [
      "How much does charging cost per kWh",
      "What is the price per unit",
      "How much will I pay to charge",
      "Compare prices and charging rates",
      "Any extra fees or parking charges",
      "Show pricing plans and discounts",
      "What are the off peak tariffs",
      "Monthly subscription cost in rupees",
      "How expensive is a full charge",
      "What is the rate for fast charging",
    ],
    Support: [
      "I need help with my account",
      "Cannot sign in or login to the app",
      "My payment failed but money was deducted",
      "I was charged twice please refund me",
      "My charger is broken and not working",
      "The charging session failed to start",
      "How do I reset a forgotten password",
      "OTP not received and app keeps crashing",
      "Contact support about a billing issue",
      "QR scan error please help",
    ],
  };
  const stop = new Set("the a an is do does are and to for my me i it in or can this with of".split(" "));
  const tokenize = text => (text.toLowerCase().match(/[a-z]+/g) || []).filter(word => !stop.has(word));

  // Multinomial naive Bayes with uniform priors and Laplace smoothing.
  const vocabulary = new Set();
  const models = Object.entries(examples).map(([category, sentences]) => {
    const tokens = sentences.flatMap(tokenize);
    const counts = new Map();
    for (const word of tokens) {
      vocabulary.add(word);
      counts.set(word, (counts.get(word) || 0) + 1);
    }
    return { category, counts, total: tokens.length };
  });
  const words = tokenize(message).filter(word => vocabulary.has(word));
  if (!words.length) return "Support";
  const scores = models.map(({ category, counts, total }) => ({
    category,
    score: words.reduce((sum, word) =>
      sum + Math.log(((counts.get(word) || 0) + 1) / (total + vocabulary.size)), 0),
  }));
  return scores.sort((a, b) => b.score - a.score)[0].category;
}

const routes = ["Charging", "Pricing", "Support", "Invalid"];
const edge = node => [{ node, type: "main", index: 0 }];
function node(name, type, typeVersion, position, parameters) {
  return { id: name, name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters };
}

const workflow = {
  id: "VidyutGoEnquiry1",
  name: "VidyutGo enquiry demo",
  active: false,
  settings: { executionOrder: "v1", saveDataSuccessExecution: "none", saveDataErrorExecution: "none" },
  nodes: [
    {
      ...node("Enquiry", "webhook", 2, [0, 0], {
        httpMethod: "POST", path: "vidyutgo-enquiry", responseMode: "responseNode", options: {},
      }),
      webhookId: "63c7e733-c98b-4ed7-9359-2da464532692",
    },
    node("Classify", "code", 2, [240, 0], {
      jsCode: `${classify.toString()}\nreturn [{ json: { category: classify($input.first().json.body?.message) } }];`,
    }),
    node("Route", "switch", 3.2, [480, 0], {
      mode: "expression", numberOutputs: routes.length,
      output: `={{ ${JSON.stringify(routes)}.indexOf($json.category) }}`,
    }),
    ...routes.map((category, index) => {
      const invalid = category === "Invalid";
      return node(category, "respondToWebhook", 1.4, [760, 180 * index - 240], {
        respondWith: "json",
        responseBody: JSON.stringify(invalid ? { error: "Expected a message of 1–500 characters" } : { category }),
        options: { responseCode: invalid ? 400 : 200 },
      });
    }),
  ],
  connections: {
    Enquiry: { main: [edge("Classify")] },
    Classify: { main: [edge("Route")] },
    Route: { main: routes.map(edge) },
  },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("./vidyutgo.json", import.meta.url), JSON.stringify(workflow, null, 2) + "\n");
}
