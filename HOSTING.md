# VidyutGo staging · Option A

This configuration targets a **personal, non-commercial prototype**. Check [Vercel's fair use rules](https://vercel.com/docs/limits/fair-use-guidelines), [Render Free](https://render.com/docs/free) and [Supabase pricing](https://supabase.com/pricing) before enabling services. Decline paid upgrades. Free instances can sleep, cold-start, pause or hit quotas. Do not accept real customer data or payments here.

Deploy the same discovery commit to both services after it has been published. Do not move DNS or disconnect the current host during staging. For an existing Supabase database already set up through Milestone 2B, run [supabase-discovery.sql](supabase-discovery.sql) **once** in SQL Editor and skip the fresh bootstrap. Apply the SQL before updating the API. Keep existing credentials.

## 1. Supabase: create a fresh database

1. Create a new Free project at [Supabase](https://supabase.com/dashboard). Choose a region near the API, e.g. Singapore. Keep the project password in a password manager.
2. In SQL Editor run [supabase-setup.sql](supabase-setup.sql) **once**. It creates the schema, roles, review functions and RLS policies. Save the returned `render_database_password` privately. Never send passwords in chat. If the result is unavailable, reset the dedicated `vidyut_api` role's password using the database administrator before proceeding. Do not rerun setup.
3. Under Connect, select **Session pooler**, port **5432**. Use the exact pooler host and project reference shown there. Construct this URL privately for Render:

   ```text
   postgresql://vidyut_api.PROJECT_REF:RENDER_DATABASE_PASSWORD@POOLER_HOST:5432/postgres
   ```

   Use the dedicated account, no query parameters. TLS certificate validation is enabled. Do not expose the `vidyutgo` schema in the Data API. No Supabase service-role or public client keys are needed.

This starts empty. The local PGlite database, passwords, sessions and test accounts stay on your machine. The app keeps its Express login system; Supabase provides managed PostgreSQL. Do not use the Supabase Auth dashboard to create VidyutGo users. The SQL generator (`npm run setup:sql`) targets a fresh project only. Future database changes require incremental migrations.

## 2. Vercel: deploy the frontend

Import the repository at [Vercel](https://vercel.com/new) as a personal project. Select the hosting branch as the production branch (Settings → Environments → Production → Branch Tracking). If the import initially builds `main`, switch the branch and deploy the hosting commit before testing. Use repository root, Vite, Node 22, `npm ci`, `npm run build`, `dist`. The two functions in `api/` are necessary. Copy the project's stable production URL, e.g. `https://your-project.vercel.app`, without a trailing slash. Login remains unavailable until step 4.

## 3. Render: deploy the API

In [Render](https://dashboard.render.com/), create a **Blueprint** using this repository, the hosting branch and [render.yaml](render.yaml). Confirm the web service is Free. Set `DATABASE_URL` to the URL from step 1 and `APP_ORIGIN` to the exact Vercel URL from step 2. Render generates `GATEWAY_SECRET`; copy it privately from Environment. Auto-deploy is off. Check `https://YOUR-SERVICE.onrender.com/healthz` for `{"ok":true}`. A direct request to `/api/market/me` should return 403.

## 4. Connect and verify

In Vercel's **Production** environment only, add `RENDER_API_ORIGIN` (exact `https://YOUR-SERVICE.onrender.com`, no trailing slash) and `GATEWAY_SECRET` (same value as Render, mark sensitive). Redeploy. Never prefix secrets with `VITE_`. Keep `DATABASE_URL` on Render only. Use the stable production URL, as other origins cannot write.

- Refresh `/account` directly. Allow for the first Render cold start. Register two fictional users, one host and one driver. Confirm that each can log out and log back in; check vehicle persistence, private inventory, submission and driver isolation.
- Use the browser network panel to confirm `/api/gateway?endpoint=me` returns 401 logged out and 200 logged in. The gateway forwards only the app's secure, HttpOnly cookie over HTTPS. Production builds need these functions; `vite preview` alone cannot serve the API.
- Test the enquiry form using the README examples. On Vercel, `/api/enquiry` executes the same classifier as the local n8n workflow; no local webhook or tunnel is exposed.
- No reviewer is seeded. If needed, the project owner can grant review to a controlled driver-only test account in SQL Editor, using its **Profile** UUID. Replace both UUID placeholders. Reverse the change with `false`. Email ownership is unverified.

  ```sql
  BEGIN;
  UPDATE vidyutgo.profiles SET can_review = true
    WHERE id = 'ACCOUNT_UUID' AND NOT can_host;
  DELETE FROM vidyutgo.sessions WHERE account_id = 'ACCOUNT_UUID';
  COMMIT;
  ```

Local validation: `npm test`, `npm run test:api`, `npm run test:hosting`, `npm run build`. Hosting tests use PGlite and local HTTP to check the SQL and gateway contracts. They cannot verify provider permissions, live TLS, DNS or provider runtime behaviour.

## Rollback

Leave the old site intact until acceptance. To cancel staging, disable the Vercel deployment and Render service, revoke the gateway and database credentials, and retain any required backup before removing a database. Local development remains available via `npm run api` and `npm run dev`.
