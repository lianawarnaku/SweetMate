# Pairwise expense net settlement

Implemented on canonical main. Local QA migration applied and web preview exported to `/tmp/sweetmate-net-settlement-web-v3` (launcher source `main-net-settlement-v3`). Production migration/native release not performed.

## Behavior

Expenses shows each roommate's net position and one Settle up action. The arrow expands all relevant unpaid expenses, their payer/date and the amount owed in each direction. Existing expense records remain available. Summary balances use pairwise net totals rather than gross reciprocal amounts. Outside participants retain their existing individual repayment flow.

The review freezes the obligations being confirmed. Server recomputation rejects stale/incomplete reviews; other roommates' shares remain untouched. Equal debts require an explicit no-payment confirmation. Recording closes the sheet and shows the existing brief confirmation. Fully resolved expenses enter History immediately; expenses with another person's unpaid share stay active.

## Persistence and corrections

`mutate_expense_net` applies every linked allocation in one transaction, backed by the expense outbox and operation receipts. Payments distinguish the reciprocal offset from actual cash. Lost acknowledgements reuse the operation ID and return current rows. The client merges all acknowledged rows together and marks all included expense IDs pending. The household journal bypass is required because Expenses owns its durable queue.

Individual allocation reversal is blocked for grouped settlements. The existing correction flow asks to reverse the complete net settlement and restores every linked allocation together. Only the recorder may reverse it. Original expenses, activities and reversed records remain available. Settlement identities use the existing account-deletion sanitizer.

## Validation

- Workspace typecheck and 150 mobile test programs passed; `git diff --check` passed.
- New tests cover direction, partial payments, equal balances, one cent, authoritative cent allocations, excluded/settled records and third-party isolation.
- Expense outbox regression covers lost acknowledgement plus restart, original operation ID replay, all linked pending IDs and batch publication.
- Transport regression ensures the new RPC uses the expense queue rather than the household journal.
- Local SQL tests passed under authenticated role: stale review rejection, reciprocal offsets, unrelated third-party share retained, History eligibility, idempotent replay, grouped reversal authorization, single-allocation reversal blocked, equal debts with no cash, outsider denial and account-deletion anonymization. Existing expense guest/account deletion SQL regression passed.
- Actual local app: Liana owed $10, Sumi owed $10 in the opposite perspective. Arrow exposed exactly the two QA expenses ($20 groceries, $10 supplies). Recorded $10 paid as Sumi, refreshed, and verified both records in History. Reversed through the UI and verified both balances restored. Recorded $10 received as Liana and verified settlement again. No real money transferred.

Only six named `QA save expense ... edited` test records from the prior test were cleaned up. Two `QA net` expenses remain settled in QA History. Original household records were retained.

Screenshots: `/tmp/sweetmate-net-breakdown.jpg`, `/tmp/sweetmate-net-confirmation.jpg`, `/tmp/sweetmate-net-settled.jpg`.
