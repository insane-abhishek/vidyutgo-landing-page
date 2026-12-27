# VidyutGo

**First runner-up — CELESTAI ’26 Design Challenge**

VidyutGo is a design prototype for finding EV chargers, comparing prices and using a single charging pass in Bangalore. The React landing page illustrates the concept. Station counts, uptime, savings, prices and the phone screen are illustrative. The beta and network claims are design copy. There is no live station feed, booking service, payment system, app download or operator integration in this repository.

## Local enquiry demo

Choose **Enquire now**, enter a fictional question and select **Send enquiry**. The form shows the category returned by n8n. It does not answer questions, create tickets, email anyone or register users for early access.

1. React sends `{"message":"..."}` to `POST /api/enquiry` (1–500 characters).
2. Vite forwards this route to `http://127.0.0.1:5678/webhook/vidyutgo-enquiry`.
3. An n8n Code node trains a small multinomial naive Bayes classifier on 30 labelled dummy enquiries each run. A Switch node routes the prediction to one of three JSON responses, e.g. `{"category":"Pricing"}`. Invalid input takes a separate HTTP 400 branch.

The model runs locally without an API key, GPU or paid inference. It uses English word counts, loses word order and can misclassify ambiguous questions. Messages with no recognised words default to Support. The examples below are smoke tests, not an accuracy evaluation.

## Run locally

Use Node.js 22.19 and npm. From the repository root:

```sh
npm ci
npm install --prefix .local n8n@2.6.4 --legacy-peer-deps --no-audit --no-fund
node n8n/local.mjs --import
node n8n/local.mjs
```

The helper uses a separate `.local` directory for n8n and its SQLite database. Import publishes the demo webhook locally. Run the import once, or after changing the workflow with n8n stopped. It replaces the workflow with ID `VidyutGoEnquiry1` in this demo instance. Alternatively, import [the workflow JSON](n8n/vidyutgo.json) into your own local n8n and publish it on port 5678.

In a second terminal:

```sh
npm run dev
```

Open [the enquiry form](http://127.0.0.1:8080/#enquiry). Keep both services on loopback and use dummy data only. The webhook has no authentication or rate limiting. A static build alone cannot serve `/api/enquiry`. If the form reports an error, check that n8n is running and the workflow is published; the editor's temporary `/webhook-test/` URL is different.

## Verify

| Dummy enquiry | Expected category |
| --- | --- |
| Is there a nearby station with a fast charger? | Charging |
| How much does a session cost per kWh? | Pricing |
| My app login failed and I need help. | Support |

- `npm test` runs the exported classifier on dummy inputs and tests the UI with mocked responses.
- `node --test n8n/smoke.mjs` exercises the running Vite proxy and n8n workflow for all three rows and a blank message.
- `npm run build` builds the frontend.

To change the training examples or routing, edit [workflow.mjs](n8n/workflow.mjs), run `node n8n/workflow.mjs` to regenerate the JSON, then reimport and restart n8n.
