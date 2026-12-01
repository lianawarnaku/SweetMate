# Other expense category — December 1, 2026

Superseded by the owner’s clarification: Other means a named outside person.
The top category filters were removed and the original new-draft category default
restored. See `expense-outside-people-2026-12-01.md` for the prepared replacement.

Other was already a supported shared expense category, but the creation form
initially selected Groceries and placed Other at the end of a horizontal row.
New manual expense drafts now default to Other. All category controls wrap, so
Other is visible without sideways scrolling, with accessible selection labels.
Existing expense categories, recovered drafts and specific imported categories
are preserved. Category is shared on the expense; this does not grant recipients
permission to edit someone else's financial terms or descriptive fields.

The Expenses screen now has All categories / Other buttons independent of role,
so the payer and recipient can each select Other without editing the expense.
The category filter affects active/history lists only. Overall balances still
use the complete expense set; selecting a balance card clears the category
filter to reveal every applicable debt. Account/household switches reset it.

Validation: workspace typecheck passed. Expense projection regressions verify
Other and all other categories in payer/recipient debt filters and balances,
partial repayment (12.50 less 2.50 gives 10.00 on both sides), settlement and void
exclusion. The balance-card runtime test verifies category-filter reset. Full
mobile suite: 124/124 test files passed. No live records changed, no
migration/deployment, no app build or TestFlight distribution was started.
Native visibility/tap acceptance remains pending a future authorized build.
