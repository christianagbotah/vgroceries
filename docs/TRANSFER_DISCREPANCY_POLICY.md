# Transfer discrepancy policy

A missing, damaged, expired or mismatched dispatched quantity must remain outstanding until evidence and a separately authorized disposition reconcile it. The pure planner checks immutable dispatch facts, current accepted quantities and original carrying value; it rejects a second open observation of the same lot and quantities outside the unreceived balance. The plan is not a receipt, stock adjustment, write-off or accounting entry.

Missing goods may be resolved only against later authoritative physical receipt evidence and a reviewer independent of the observation, dispatch and those receipts. Damage, expiry and quantity mismatch require a separate custody/disposition workflow. Do not use the policy alone to mark a transfer closed.

Remaining integration: append-only discrepancy and resolution tables with transfer-row locking, database guards, scoped API and staff screen, idempotency, independent review, closure gate for unresolved observations, quarantine/return/loss handling and separate approved accounting reconciliation. No production commands or feature flags are changed by this branch.

## Persistent register candidate
Scoped GET and idempotent POST at /api/v1/inventory/transfer-requisitions/{id}/discrepancies. Default off via INTERNAL_TRANSFER_DISCREPANCIES_ENABLED and the existing transfer gate. Same transfer lock serializes all writers; unresolved observations block closure, and unresolved non-missing lots cannot enter ordinary saleable receipt. Maximum 100 observations per transfer. Only missing goods found in later receipts may be resolved here; physical quarantine/return/loss and financial disposition remain separately governed. Exact CI and isolated migration rehearsal required.
