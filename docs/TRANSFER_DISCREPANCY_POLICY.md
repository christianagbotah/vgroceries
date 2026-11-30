# Transfer discrepancy policy

A missing, damaged, expired or mismatched dispatched quantity must remain outstanding until evidence and a separately authorized disposition reconcile it. The pure planner checks immutable dispatch facts, current accepted quantities and original carrying value; it rejects a second open observation of the same lot and quantities outside the unreceived balance. The plan is not a receipt, stock adjustment, write-off or accounting entry.

Missing goods may be resolved only against later authoritative physical receipt evidence and a reviewer independent of the observation, dispatch and those receipts. Damage, expiry and quantity mismatch require a separate custody/disposition workflow. Do not use the policy alone to mark a transfer closed.

Remaining integration: append-only discrepancy and resolution tables with transfer-row locking, database guards, scoped API and staff screen, idempotency, independent review, closure gate for unresolved observations, quarantine/return/loss handling and separate approved accounting reconciliation. No production commands or feature flags are changed by this branch.
