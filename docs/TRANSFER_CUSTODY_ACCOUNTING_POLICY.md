# Post-closure custody accounting — planning boundary

The custody resolution already records physical release or disposal of the entire quarantined lot. Its journal must consume **the nominal value previously debited to quarantine**, not the original dispatched carrying value (which may include historical rounding).

- Release: debit destination inventory, credit the original quarantine account.
- Disposal: debit inventory loss, credit the original quarantine account.
- Zero value: retain nonmonetary recognition evidence; no zero journal lines.
- Do not repeat dispatch/receipt clearing or historic rounding. The resolution cannot precede closure or post outside the approved open period.
- A prior active admission journal must be linked to the exact disposition. For aggregate admission, allocate its quarantine debit against all immutable admitted lots and prove conservation before using a per-lot value. Do not treat a caller-supplied allocated amount as proof.
- A changed quarantine account requires an independently approved carry-forward policy. Do not silently use today's mapping.

The pure planner tests valuation and chronology but is not a database authority. Next: derive source identities from approved custody decisions and immutable movements, reconstruct admission allocation from persisted journal and disposition evidence, enforce source uniqueness, independent financial approval, transaction locks and period closure checks, block admission reversal while dependent custody recognition is active, add immutable reversal and combined reporting/API/UI, exact CI and isolated restore rehearsal. No physical stock change, external GL posting or live financial activation.
