# Immutable online-order market snapshot

Current checkout, price catalogue and payment authority remain Ghana-only. Add a Ghana market/currency snapshot to existing orders, based on the established GHS-only implementation; no monetary conversion, no historical location invented. New checkout captures actual configured stock location in the same transaction. Database prevents mutation of these fields and foreign currency until the full financial migration is verified.

Payment initiation reads the order snapshot and rejects incompatible runtime market/location. Provider evidence must match attempt and order currency. A late verified success after location mismatch is recorded as a successful capture requiring review; it cannot allocate new stock in a different branch. Original GHS legacy rows with unknown location preserve existing behavior.

Exact integer/major amount helpers include NGN (two fractional digits) and XOF (zero); no foreign market charging enabled. Price books, POS/refund/accounting currency snapshots, merchant-specific adapter resolution, route/market isolation and validated real country phone rules remain required. No production migration in this PR.

Fulfilment commands and query eligibility now also enforce the immutable checkout stock location, including expired-hold recovery. Legacy orders with unknown location keep existing reservation authority. Foreign market activation remains disabled.
