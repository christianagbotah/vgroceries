# Supplier document and posted liability register

The existing paginated, administrator-only branch-scoped register now distinguishes physical document evidence from verified internal liability. Posted histories are replayed against actual approved historical chart mappings and exact journal sequence in one repeatable-read snapshot. Unposted or reversed invoices have no active posted balance; open and settled are internal accounting states, not proof of external payment. Pending requests do not affect liability. Overdue means an active posted positive balance and a passed due date. No extrapolation across pages, payment initiation, financial activation or external attestation.

The bounded batch loads up to 25 visible invoices, 500 requests per invoice and 1,000 accounting periods. Conflicting history fails closed. Independent statement reconciliation, accountant acceptance and external settlement evidence remain separate.
