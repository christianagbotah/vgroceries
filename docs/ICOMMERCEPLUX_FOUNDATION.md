# iCommercePlux — reusable commerce product

Variety Groceries is the first installation. Keep the existing repository and
live domain while separating product and merchant identity.

## First implementation
Public business identity is read from the existing BusinessProfile singleton.
Header, footer and mobile search consume the same server-resolved identity.
The approved Variety Groceries logo is retained for that exact business name;
other names use text until configurable logo media is implemented. This is
not complete rebranding: metadata, receipts, notification templates, payment
descriptions, legal content, category-specific layouts and media remain.

## Independent installations and template registry
Use one source and versioned runtime, one dedicated database per installation.
Each installation selects a category and a compatible published template.
FreshMarket 001 is the implemented grocery hero; other templates are not yet
available. A central developer registry must track assignment history,
version compatibility, reusable/exclusive assignments and installation IDs.
Changing a storefront template must not mutate stock, orders or accounting.

## Branch and warehouse authority
Reuse Location, UserLocation, StockPosition and LogisticsNode where suitable.
Define headquarters, branches/outlets and warehouse stock locations with
explicit membership and permissions enforced server-side. Review every read
and write path, particularly customer orders and POS, before claiming branch
isolation. The current commerce.locationId singleton cannot serve as the
authority for arbitrary branches. Branch identity and fulfillment locations
must be persisted on transactions, not accepted from a browser without
authorization. Head office sees consolidated views; branch staff see only
authorized records. Customer association must not leak other-branch details.

Stock transfers: request, approve, reserve, dispatch, in-transit, receive,
reconcile discrepancies and close. Maintain quantity and valuation ledger
integrity, immutable audit history and idempotent commands. No stock increase
at destination before receipt. Support direct branch procurement through
supplier purchase orders, branch-addressed receipts, invoice and accounting
reconciliation. These are design requirements, not yet implemented.

## Company-owned branding, December 2026

The merchant administrator settings now include upload, replacement and removal of a bounded normalized company logo. The logo is stored inside the installation database (not a shared media directory), with a revision check under the BusinessProfile row lock and an audit event recording actor, revision, size and digest. The public identity exposes only the approved raster projection and business name; contact details use the existing public-contact projection, with registration number/credentials excluded. Existing Variety Groceries fallback is retained for compatibility. The current source still needs generic merchant metadata/favicon, brand palette/template choices and historical receipt/notification branding. New installations must replace the historical seeded Variety Groceries profile before exposure, and must receive an independent PostgreSQL database and role, own API/web instances, hostnames and runtime/media configuration. A shared control plane coordinates provisioning and subscriptions; do not copy live Variety Groceries business data into a customer database. This source change is not deployment or SaaS isolation certification.

## Dedicated SaaS installation boundary

The proposed new SaaS hostname scheme is `<slug>-commerce.lightworldtech.com` via the central registry (separate from existing merchant domains). An installation has an immutable UUID, slug and hostname; provision `icommerceplux_<slug with hyphens replaced by underscores>` PostgreSQL database and separate `_app` and `_migration` roles, distinct loopback API/web ports in 20000–29999, separate configuration/runtime/state directories. The API optional installation binding checks environment, exact DB/role/origin and dedicated media namespace, then independently checks actual database and session role, privilege flags and trusted InstallationIdentity row at startup. Legacy installation mode remains for existing Variety Groceries. New SaaS commissioning must set all identity fields, not silently use legacy mode. The migration owner enrolls the marker; grant runtime SELECT only on InstallationIdentity (explicitly revoke inherited mutation privileges); deny cross-tenant CONNECT and cross-role membership at the PostgreSQL cluster, and verify using two real independently provisioned DBs and roles. A startup identity check is not sufficient proof of grants, DNS, storage policy or subscription enforcement. Fresh installation setup must replace the old historical seeded profile, catalog/CMS/receipts and use its own secrets before exposure. Do not copy Variety Groceries production data. The separate iCommercePlux product frontend is delivered independently; it does not share merchant cookies or backend database connections.

## Merchant palette configuration
The merchant administrator can choose one of five curated palettes (forest, ocean, plum, slate, copper) or reset the installation default. The selection shares the logo revision lock, tenant-local database and audit trail; concurrent logo and palette edits require refresh. Public identity returns only an allowlisted token. Root-level CSS variables cover primary actions, navigation, accents and portal content; semantic stock, success, warning and payment error colors remain unchanged. Existing merchants retain their default palette until explicitly changed. This is a preset system, not arbitrary user CSS or a complete industry storefront template catalog. Hosted CI verifies request rejection, revision conflicts, logo preservation/removal, palette reset and text contrast. No live migration or merchant change is authorized by the candidate.

## General commerce storefront
The dedicated installation hostname selects general-commerce-001 at server runtime. Existing Variety Groceries retains FreshMarket. The neutral home, catalogue navigation, shop, category headers and product copy use merchant identity and actual catalogue; no hardcoded grocery hero or category photographs, Accra delivery claim, grocery assistant launcher or sample tracking reference. This is an operator-selected default, not yet an administrator-selectable template catalog. New tenant data still must be cleanly initialized, public support/policy pages and checkout/notifications need individual branding review, and direct assistant routes require a separate domain-specific capability review. The browser rehearsal uses the isolated CI mock catalogue, not a provisioned customer tenant.

## Merchant transaction messages
The order email and SMS worker validates its dedicated runtime database identity before staging and again before composing a claimed message. Unbound workers refuse enrolled merchant DBs; configuration mismatch aborts the transaction rather than consuming the queue. Tenant tracking and image links use the enrolled HTTPS hostname. The merchant's current public name and browser logo are used; sender labels are header-safe. Original merchant image links are retained only for the legacy origin. Provider credentials, sender mailbox authorization, SMS sender approval and deliverability remain installation-specific commissioning requirements. OTP, password reset and other notification channels must be audited separately before new-merchant activation. No real messages are sent by the tests.

## Dedicated merchant commercial admission (initial scope)
New checkout completion, new POS stock holds and new till opening require a signed central entitlement with the corresponding storefront or pos module, after resolving existing idempotent replays. The application reads an atomic root-owned bundle at /etc/lightworld/icommerceplux/<slug-with-underscores>/entitlement.json on each new admission; parent directories and file cannot be group/world-writable, symlinks are refused. Bundle fields: minimumRevision, revoked, publicKey (Ed25519 SPKI PEM), envelope containing canonical base64url payload and signature. The trusted operator must publish the bundle and revision/revocation state atomically; no licence signer/private key on the tenant, no user-supplied file/URL. Missing, invalid, expired, revoked or wrong-tenant bundles deny new admission. Signed grace permits existing merchant use within the bounded signed validity, never activation. Existing obligations (reserved counter sales, release, till close, payment callbacks, reconciliation and refunds) remain subject to their existing authority, not subscription admission. The legacy unbound Variety installation is unaffected. This is the initial three-command gate, not full module authorization, staff/branch quota enforcement or licence issuance/revocation delivery. Deployment must not expose new tenants until remaining control-plane and commissioning gates pass.
