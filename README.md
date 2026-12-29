# VidyutGo

**First runner-up — CELESTAI ’26 Design Challenge**

VidyutGo is developing a peer-to-peer EV charging marketplace. The original landing page illustrates a proposed charging experience. Network figures, savings, stations and the phone session are simulated. The account service and private host inventory use a real development database. There is no live station feed, booking service, payment system or operator integration.

## Marketplace · Charging discovery

For a separate non-commercial staging site, see [Vercel + Render + Supabase](HOSTING.md). The commands below remain local. Hosting setup does not migrate accounts or change DNS.

Use Node.js 22.19 and npm. From the repository root, in two terminals:

```sh
# Terminal 1 (install once before starting either service)
npm ci
npm run api
```

```sh
# Terminal 2
npm run dev
```

Open [My account](http://127.0.0.1:8080/account) using this exact origin. Create an account with a dummy email and unique 12–128 character password. Select hosting during signup to enable charger management alongside driving. A driver-only account has no inventory access. Hosting is self-selected and cannot yet be changed after signup. Use fictional charger nicknames and city names only. No listings are public.

Vite proxies `/api/market/` to Express on `127.0.0.1:8787`. The API automatically applies [SQL migrations](server/migrations) to server-side PostgreSQL (PGlite) in `~/.vidyutgo/market-dev` (`%USERPROFILE%\.vidyutgo\market-dev` on Windows). Run just one API process. Stop with Ctrl+C before restarting. No hosted credentials, Docker, browser storage or n8n are required for accounts. Protect the database directory; it contains local account and listing data.

Passwords use salted scrypt. Session tokens are random, stored as digests on the server, and sent in seven-day HttpOnly, SameSite=Strict cookies. Logout invalidates the session. The API validates JSON and write origins, rate-limits auth requests and uses a restricted role with PostgreSQL row-level security for profiles and listings. The embedded database owner is trusted for migrations and authentication.

**Local development only.** Before a pilot, add HTTPS and Secure cookies, email verification, password recovery, host checks, production secrets management, backups, monitoring and a deployment security review. No Supabase project is connected. See [audit and phased roadmap](MARKETPLACE.md).

### Driver dashboard

Driver accounts open on **Home**. Under **Vehicles**, add an EV model, battery capacity in kWh and one preferred connector. Your first vehicle is the default until you choose **Set default**. Edit and remove vehicles here too. Your private garage is stored in PostgreSQL and restricted to your account. These are user-entered preferences; the app does not validate physical compatibility or show live battery charge.

Use **Profile** to see your account ID and change your display name. Host accounts open in their existing inventory; choose **Driver view** to manage a garage, then **Host view** to return. Host names are locked while a submission is pending. Reviewers retain the separate review dashboard. Bookings and Saved are future features.

### Explore chargers

Open **Explore** or **Explore chargers**. The map and list share the All, Public Stations, Private Chargers and city filters. Select a numbered group to zoom in or choose between chargers at a shared point. Select a marker or list item for details. The optional location button computes straight-line distances in memory on your device. No location is posted to the API. Map tiles are requested from OpenStreetMap for the visible area.

- Public stations: six directory records in Bengaluru and Mysuru from [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL), 29 December 2026. The selected nodes were tagged `amenity=charging_station` and `access=yes`. See [the snapshot](src/lib/discovery.ts) for the node IDs. These records can be incomplete or outdated. A listed fee status does not guarantee a tariff or live availability.
- Private chargers: approved hosts' listings stay hidden until their owner selects **Show in discovery** on the approved card. Use **Hide from drivers** to withdraw. A material edit clears consent and approval. Only signed-in drivers can request the shared listing fields. A supported city displays a city-centre marker; distances are to that centre. Unmapped cities are list-only. Driver views can be refreshed to pick up changes.
- Local migration `004_discovery.sql` runs on API startup. For an existing hosted database set up through 2B, apply [supabase-discovery.sql](supabase-discovery.sql) once before deploying this branch. Do not rerun the full bootstrap.

### Local review walkthrough

Development review checks a host display name and private charger details. Approval does **not** verify a person's identity, charger ownership, electrical safety or operational status. It never publishes a listing. Use fictional data only, including in reasons. Do not enter addresses or identity documents.

1. Register a host, add a charger and choose **Submit for review**. Log out.
2. Register a separate driver-only account you control for the reviewer. Open **Profile** and record the **Account ID**. Use a unique password. Do not promote someone based on an email or display name; email ownership is unverified.
3. Stop the API with Ctrl+C. In PowerShell, from the repository root, run:

   ```powershell
   $reviewer = Read-Host "Paste the reviewer account UUID"
   npm.cmd run api -- grant-review $reviewer
   npm.cmd run api
   ```

4. Log back in as that account at `/account`. The admin queue shows pending submissions only. Enter a reason (1–500 characters) for **Approve** or **Reject**. The host can read it. Use **Refresh queue** to fetch new submissions.
5. Sign back in as the host or use **Refresh status** in a separate browser profile. A rejected listing can be resubmitted directly or edited, saved as a draft and submitted again. Editing a pending charger is locked. Removing it cancels the submission and deletes the listing. Changing any saved detail after approval requires another review.
6. To remove reviewer access, stop the API, run `npm.cmd run api -- revoke-review $reviewer` in the same PowerShell session, then `npm.cmd run api`. Both role commands invalidate existing sessions. No administrator is seeded. Only the local machine operator can grant access; hosts are ineligible.

`npm run test:api` uses an isolated disk database and HTTP server with a driver, two hosts and a reviewer. It covers authorization, validation, direct RLS checks, reviewer privileges, stale decisions, session revocation and persistence after reopening the database. `npm test` includes UI tests with mocked HTTP responses.

## Local enquiry demo

Choose **Enquire now**, enter a fictional question and select **Send enquiry**. The form shows the category returned by n8n. It does not answer questions, create tickets, email anyone or register users for early access.

1. React sends `{"message":"..."}` to `POST /api/enquiry` (1–500 characters).
2. Vite forwards this route to `http://127.0.0.1:5678/webhook/vidyutgo-enquiry`.
3. An n8n Code node trains a small multinomial naive Bayes classifier on 30 labelled dummy enquiries each run. A Switch node routes the prediction to one of three JSON responses, e.g. `{"category":"Pricing"}`. Invalid input takes a separate HTTP 400 branch.

The model runs locally without an API key, GPU or paid inference. It uses English word counts, loses word order and can misclassify ambiguous questions. Messages with no recognised words default to Support. The examples below are smoke tests, not an accuracy evaluation.

### Optional n8n setup

With Vite running, in a separate terminal (first two commands are initial setup only):

```sh
npm install --prefix .local n8n@2.6.4 @langchain/langgraph-checkpoint@1.0.0 --save-exact --legacy-peer-deps --no-audit --no-fund
node n8n/local.mjs --import
node n8n/local.mjs
```

The helper uses a separate `.local` directory for n8n and its SQLite database. Import publishes the demo webhook locally. Run the import once, or after changing the workflow with n8n stopped. It replaces the workflow with ID `VidyutGoEnquiry1` in this demo instance. Alternatively, import [the workflow JSON](n8n/vidyutgo.json) into your own local n8n and publish it on port 5678.

The checkpoint dependency is pinned for n8n startup compatibility. The classifier itself uses no LangChain service. This npm release of n8n and its dependencies have deprecation warnings; keep it isolated for the demo.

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
