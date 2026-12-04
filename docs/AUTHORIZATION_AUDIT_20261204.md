# Variety Groceries — authorization audit checkpoint (2026-12-04)

## Scope and evidence

Read-only source audit of the current main branch. No production data, credentials, customer records, or runtime configuration were accessed or changed.

Reviewed:
- `apps/api/prisma/schema.prisma` persisted `Role` enum.
- `packages/contracts/src/identity.ts` and `staff-management.ts` role contracts.
- `apps/api/src/identity/access.guard.ts` and `permissions.ts`.
- `docs/PERMISSIONS.md`, `src/lib/perms.ts`, demo staff fixtures, recruitment UI and API.
- Guarded controllers and service-level actor/role checks across inventory, fulfilment, dispatch, logistics, payments, refunds, POS, transfers, CMS, customer claims and reporting.

## Confirmed role-model distinction

The persisted PostgreSQL `Role` enum currently contains only:

- `admin`
- `inventory_manager`
- `cashier`
- `customer`
- `rider`

The production staff recruitment contract permits only `rider`, `cashier`, and `inventory_manager`; admin provisioning is a separate privileged path. `src/lib/perms.ts`, `docs/PERMISSIONS.md`, and demo fixtures also describe UX personas such as `owner_admin`, `operations_manager`, `inventory_officer`, `picker_packer`, `dispatcher`, and `finance_reviewer`. These are not persisted API roles and must not be mistaken for production authorization identities. The permissions document itself correctly labels role-aware menus as UX-only, but parts of its matrix and “source of truth” wording can be misread as production RBAC.

## Backend authorization shape

`AccessGuard` authenticates the principal on protected controllers. It enforces a permission only when a handler/class has `@Permission(...)` metadata. `hasPermission()` currently recognizes `admin` and `inventory_manager` for the declared permission set. Many other protected controllers therefore rely on explicit service/controller checks, rather than a single complete role matrix.

Representative source patterns observed:
- Inventory routes use explicit permission metadata for read, receive, adjustment request and adjustment approval.
- CMS and several logistics administration routes use explicit `admin` checks.
- POS/cashier services use persisted cashier/location relationships and service-level ownership checks.
- Rider dispatch routes and dispatch command services enforce assigned-rider ownership and state transitions.
- Transfers, fulfilment, payments, refunds, customer claims and supplier workflows have separate service-level authorization logic and require dedicated negative-case tests.

## Risks and decisions required before a role-model migration

1. Do not add the demo persona names to PostgreSQL or silently map them to `admin`/`inventory_manager`.
2. Decide whether production roles remain coarse persisted roles with explicit capability grants, or whether named operational roles become first-class persisted roles. The choice affects migrations, staff invitations, contracts, API guards, audit attribution, frontend session types and existing staff records.
3. Preserve maker/checker separation for financial decisions, inventory adjustments, refunds, supplier decisions and cash reconciliation.
4. Preserve branch/location-scoped access independently of role. A role grant must never imply access to every branch.
5. Keep rider access limited to assigned jobs and the minimum customer/delivery data needed for that job.
6. Build deny-by-default route/action tests for every role and cross-location negative cases before any activation.

## Current status

This is an audit finding, not an authorization redesign or a claim that every route is unsafe. Existing route/service checks and domain-specific regression suites remain in place. AUTH-04 and AUTH-05 stay open until the complete endpoint matrix, negative tests, location scope, audit actor attribution and owner-approved role model are verified. No migration, role assignment, privilege change or deployment was performed.
