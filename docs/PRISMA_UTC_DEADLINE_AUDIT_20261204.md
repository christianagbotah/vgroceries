# Prisma/PostgreSQL UTC deadline audit — 4 December 2026

## Current runtime state

- The active canonical API on port 3027 runs from the retained `varietygroceries-api` release. Its source and compiled runtime both contain `PrismaPg({ options: "-c timezone=UTC" })` and the startup guard that checks the connection session timezone and clock delta.
- The active POS-integrated API on port 3049 runs from the consolidated API workspace. Its source and compiled runtime also contain the same UTC adapter option and startup guard.
- Both API environment files target `localhost:5432/lightworld_variety_uat`. The PostgreSQL server default timezone observed by a direct read-only connection is `America/Toronto`; the API adapter overrides each Prisma session to UTC. The separate POS PostgreSQL service on port 55436 remains present but is not the target of the 3049 API.
- Both API services are active and their readiness endpoints report the database as up. No production data, API environment, database topology, Nginx target or feature flag was changed during this audit.

## Regression coverage in this change

The existing non-UTC CI step runs `prisma-utc-expiry.spec.ts` and `prisma-utc-commerce-expiry.spec.ts` with `TZ=America/Toronto`. The current coverage includes:

- Web/native session and access-token expiries, staff invitations, password-reset tokens and phone OTP challenges.
- Order-email verification OTP challenges using the same `CustomerOtpChallenge` model but a distinct purpose.
- Guest checkout expiries, stock reservations, POS stock holds, payment-provider expiries and internal-transfer reservation deadlines.
- Delivery-slot and pickup-appointment windows across Toronto's spring-forward and repeated autumn hour; persisted pickup snapshots and attendance records must preserve the same instants.
- Exact inclusion at a window's start and exclusion at its end.
- `Idempotency.createdAt` and login/tracking throttle windows anchored to PostgreSQL `now()` rather than application-supplied `Date` values.

The idempotency model has no `expiresAt`/TTL field; it uses the actor/operation/key uniqueness tuple and a PostgreSQL-default `createdAt`. `LoginThrottle.windowStart` and `TrackingThrottle.windowStart` are written with SQL `now()`.

## Read-only shared-UAT aggregate

A count-only query was run in a read-only transaction on 4 December 2026. It returned no identifiers, contact details, tokens or customer data.

| Category | Expired/past | Future/live | Notes |
| --- | ---: | ---: | --- |
| Unrevoked sessions | 5 | 0 | 17 session rows total |
| Pending staff invitations | 0 | 0 | No pending invitations |
| Unconsumed password resets | 0 | 0 | — |
| Pending customer OTP challenges | 2 | 0 | Includes phone/order-email purposes |
| Unrevoked guest checkout sessions | 11 | 0 | — |
| Active stock reservations | 3 | 0 | Expired rows remain stored; query predicates exclude them |
| Held POS stock holds | 0 | 0 | — |
| Payment-provider expiries | 0 | 0 | — |
| Internal-transfer reservation expiries | 0 | 0 | — |
| Booked pickup appointments | 0 | 0 | — |
| Active delivery slots | 1 | 0 | One active slot is past its end time |
| Shipment-leg SLA deadlines | 0 | 0 | — |

The database also contained 23 idempotency rows, 26 login-throttle rows and 34 tracking-throttle rows. These are aggregate counts only. No rows were revoked, rewritten, deleted or backfilled.

## Remaining gaps and safety boundary

- The counts above do not prove every historical `expiresAt` was stored with the intended lifetime. A duration/anomaly review by record class is still required before any historical repair.
- Five unrevoked sessions, eleven unrevoked guest sessions, three active expired reservations and two pending expired OTP challenges remain stored but are already past their recorded expiry. Do not bulk-revoke, rewrite or delete them without a reviewed, owner-authorized remediation plan.
- `ShipmentLeg.slaDeadline` is generated from a JavaScript `Date` and persisted through Prisma; the global UTC adapter/startup guard applies, but it does not yet have a dedicated non-UTC persistence regression test.
- Other workers and provider callback paths using a connection factory outside the canonical `Database` provider still require separate audit.
- Independent encrypted offsite backup/restore, authenticated business-workflow acceptance and uploaded-media acceptance remain separate gates.

This change is test and documentation only. It introduces no schema migration, live-data mutation, runtime deployment or feature-flag change. GitHub CI results are required before merge.

Tracking: GitHub issue #109.


## CI follow-up — 4 December 2026, 07:48 UTC

- Exact-head API run `47284860664` completed with one failure in the new database-clock test; the pickup-window/DST fixture passed, and the earlier UUID/hex tracking-key issue no longer failed.
- Root cause: the test incorrectly asserted that Prisma's `Idempotency.createdAt` value must be within 1 ms of PostgreSQL `transaction_timestamp()`. The observed implementation does not establish that field as a database-owned throttle clock; it is not a valid assertion for this test's stated purpose.
- Corrected the test to scope the PostgreSQL-clock assertion to the two explicitly SQL-written throttle windows (`LoginThrottle.windowStart` and `TrackingThrottle.windowStart`). Idempotency creation remains covered for a valid persisted Date value, without claiming its clock ownership.
- No database trigger, schema, migration, runtime behavior, payment state or shared database was changed. Both synthetic test fixtures remain inside forced-rollback transactions.
- Commit: `17022ae7d3fecb4d58f9e58c3a17e127cf7f633a`. Exact-head CI is pending; do not merge until API and frontend workflows pass.
