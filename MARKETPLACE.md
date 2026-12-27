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

Only phase 1 is in scope for this branch.
