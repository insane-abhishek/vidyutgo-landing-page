# Marketplace engineering notes

## Audit at ee22e05

The initial local snapshot includes the React/Vite landing page, animated reveals, enquiry form, n8n workflow and tests. Build and 12 tests passed. The exported classifier runs on sample data; the UI tests use mocked responses. The live webhook requires a separately running n8n instance. The only routes were `/` and a catch-all. No interactive dashboard source was present in the workspace or on the current remote main tip.

The phone session, operator names, station counts, uptime, savings and pricing were static. The download and walkthrough buttons had no handlers. No account backend, real station feed, charger inventory, reservations, payments or device controls existed.

## Phases

1. **Private inventory.** Keep React/TypeScript and the existing theme. Use a same-origin Node API with server-managed sessions. The development database is PostgreSQL via PGlite on disk, one server process per data directory. No Supabase credentials or Docker were available. Apply transaction-scoped identity and a restricted Postgres role for profile/listing access. All accounts can drive; hosts opt in at signup. A host account does not establish ownership of a physical charger. Listings remain private.
2. **Discovery and availability.** Verify hosts, charger ownership and operator data sources before publishing. Add explicit publication consent, public/private charger types, connector and vehicle compatibility filters, approximate locations, recurring local hours, exceptions and time zones. Keep exact addresses in a separate restricted table. Review migration to managed PostgreSQL/Supabase Auth before a shared pilot: map identity IDs, migrate data, require password resets if necessary, adapt policies to `auth.uid()` and rerun isolation tests. Never expose privileged keys in React.
3. **Reservations.** Drivers request slots; hosts approve or decline. Add expiry and cancellation. Approve atomically with a PostgreSQL exclusion constraint on charger and overlapping half-open `tstzrange` intervals for confirmed bookings. Test simultaneous approvals. Reveal exact directions only to the confirmed driver during a limited window, with access logs.
4. **Trust and commerce.** Limit reviews to completed reservations, add moderation and disputes. Pilot sandbox payments with server-calculated quotes, signed idempotent webhooks, refunds and host payouts after compliance review.
5. **Hardware.** Pilot permissioned operator/OCPP integration with telemetry, metering reconciliation, safety checks and offline failure handling before any remote control.

## Milestone 2A · Local review only

This branch adds private review to phase 1. Discovery, publication and scheduling remain future work. Review is per charger, with the host's display name as context. It grants no host-wide verification.

`src/pages/Account.tsx` sends `POST /api/market/listings/:id/submit`. `server/api.mjs` resolves the session, checks the host capability and updates an owned draft or rejection. `asMember` in `server/database.mjs` sets the authenticated account ID for the duration of the SQL transaction. The database role is server-only; clients have no SQL connections.

`server/migrations/002_review.sql` keeps existing RLS, restricts insertable columns and assigns a fresh submission UUID on each transition to pending. Reviewers use `GET /api/market/reviews` and `POST /api/market/reviews/:submission_id`. Two narrowly scoped database functions recheck reviewer eligibility and exclude self-review. Only a matching pending attempt can be decided. A stale decision returns HTTP 409. The database stores the latest decision, reason, reviewer ID and time. There is no permanent review history: material changes clear the decision and return the listing to draft. Saving identical values preserves approval.

For the complete flow and operator commands see [the README](README.md#local-review-walkthrough). `server/api.test.mjs` exercises the API and database together.

## Milestone 2B · Driver dashboard

`src/components/DriverDashboard.tsx` handles the driver menu, garage and profile. Hosts can switch views without changing roles. `src/lib/market.ts` shares the authenticated request helper with the host and review screens. `server/migrations/003_driver.sql` adds owner-only vehicles and grants profile updates for the name column only. The API returns the garage in preference order after each write: most recently selected first, then oldest added. Removing the default automatically restores the next choice. Name edits are blocked during a pending review.

## Charging discovery

Drivers can browse the public OSM snapshot and an authenticated projection of opted-in, approved listings. The normal inventory endpoint remains owner-only. The `discover_chargers()` function returns only listing ID, allowlisted city/centre, site category, connector, power and price. No free-form host fields, reviewer notes or residential coordinates are returned. `reset_publication` runs after `check_review` to clear sharing when approval is lost. Existing listings default to hidden.

See [Explore chargers](README.md#explore-chargers) for map sources and distance semantics. Host availability, reservation requests, favourites and payments remain future work.
