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

## Endpoint/action enforcement inventory (source review; not a grant of new access)

| Surface | Authenticated route family | Enforcement observed | Required negative-case evidence |
|---|---|---|---|
| Inventory | `/inventory/*`, physical stocktake | `AccessGuard` plus explicit `inventory.*` permission metadata; service enforces actor location membership and maker/checker split | cashier/customer/rider denial; inventory manager cannot approve; cross-location request denied before DB work |
| Catalogue/media | `/catalog-admin/*`, `/product-media/*` | `AccessGuard` plus create/media permission metadata; publication/approval separated from preparation | cashier/customer/rider denied; inventory manager cannot approve/publish |
| Dispatch administration | `/admin/dispatch/*`, `/admin/riders/*` | `AccessGuard` plus controller-level `admin` requirement | every non-admin denied before command/query; audit actor is authenticated principal |
| Rider workspace | `/rider/*` | `AccessGuard` plus controller-level rider-role check; query/command services scope jobs by authenticated rider ID | non-rider denied; rider A cannot read or mutate rider B's job |
| Refunds | `/refunds/*` | `AccessGuard` plus controller-level admin check; action service enforces refund lifecycle and cumulative bounds | all non-admin roles denied; maker/checker and duplicate action negative cases |
| Payments | `/payments/*`, provider event/callback routes | authenticated customer/staff boundaries plus provider-specific callback verification and payment ownership checks in services | cross-customer order/payment denial; callback identity collision and amount/currency mismatch |
| Fulfilment/orders | `/fulfilment/*`, `/orders/admin-*`, customer account routes | guard plus service/controller actor, role, ownership and state-transition checks | customer cross-order denial; staff role denial; branch scope and stale-state rejection |
| POS/cashier | `/pos-*`, `/cashier-*` | guard plus cashier/till/location ownership and service-level actor checks | wrong cashier/till/location denial; non-cashier command denial; no mutation before authorization |
| Transfers | `/transfers/*` | guard plus transfer service role/location grants, state and idempotency checks | source/destination cross-location denial; unauthorized receipt/close/reconciliation denial |
| Logistics/pickup | `/admin/logistics-*`, `/pickup-*`, delivery schedule | guard plus explicit administrator or booking/customer ownership checks in controller/service | non-admin mutation denial; cross-customer booking denial; capacity/branch boundary checks |
| CMS/admin configuration/reports | `/cms/*`, `/admin/*` | guard plus explicit admin checks in controllers/services; individual read-only/report scopes vary | non-admin read/write denial, branch data leakage and audit attribution |

This inventory is a navigation aid. It does not assert that every row has a complete automated endpoint matrix. The new `authorization-matrix.spec.ts` pins the declared permission set across all five persisted roles and exercises `AccessGuard` authentication-before-authorization behavior. Domain-specific ownership/location tests remain necessary; gaps stay open until independently evidenced.

### 2026-12-05 rider HTTP ownership regression
- Existing HTTP suite already exercises owner-only active list/detail, legitimate commands and role boundaries. New regression exercises all six job lifecycle/note mutations against a different rider's assigned job, snapshots job/order, proof/events, actor audit/replay and related outbox evidence, then uses the actual owner to complete the job and verifies history/detail remain private. COD cash declaration ownership is separately covered by `cod-cash-declaration.spec.ts` (foreign rider receives 404). No runtime policy changed. Exact-head CI remains required.
