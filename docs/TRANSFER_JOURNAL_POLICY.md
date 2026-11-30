# Internal transfer accounting policy — candidate

The closed-transfer journal planner requires real, independently approved chart codes for the specific source/destination branch pair. It records a source inventory credit, saleable destination and quarantine inventory debits at recorded nominal lot values, verified loss debit and explicit signed rounding adjustment. Amounts are exact integer pesewas. Zero-valued transfers require an audit record, not invented monetary journal lines.

This first policy deliberately limits the closed-transfer batch to a single approved accounting period containing dispatch, closure and posting. Cross-period and still-in-transit transfers need event-level clearing accounts and separate posting/settlement events; they must not be posted by this planner. No tax, revenue, cash or supplier liabilities are implied. Reversal swaps exact original account entries; do not silently use current mappings.

The pure planner is not a live journal service. Persistence must use immutable approved mappings, unique source keys, independent maker/checker, open periods, transaction serialization, source evidence checks, explicit approval/rejection and reversal, read-only reporting, and default-off activation. No synthetic chart codes are production defaults. An actual accountant must approve policy and mappings before activation.
