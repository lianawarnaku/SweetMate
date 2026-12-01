# Named Other expense participants — December 1, 2026

Owner clarified Other means a named person outside the household. Removed the
All categories / Other buttons from the top of Expenses and restored the original
Groceries default for new manual drafts. Existing expense categories/records are
unchanged. Other now appears next to household members in both Who paid? and
Split between. It opens an inline name entry; Add person registers an expense-only
person, then selects them in the requested role. Existing named outside people
can be selected directly. Closing/cancelling a draft cannot let a late response
populate a different draft. Saves have bounded requests and stable IDs; same-name
retries return the existing household person without creating a login.

Named guests are included in the same integer-cent shares and owed totals as
members. The server authors guestPeople labels from its registry and rejects
cross-household or unregistered IDs. A guest can pay for a member, or owe a member;
no synthetic Auth account or household membership is created. Nudges remain
limited to active real household members. Direct registry writes are denied.

Payer, creator or host may manually record a guest debtor's actual partial/full
repayment. Payment actorId remains the debtor, and new optional recordedBy stores
the real person who recorded it. Only that recorder can reverse the entry while
still authorized. Existing own-member repayment rules remain intact. Immutable
payment history, idempotent operation receipts, balance locks, exact shares,
settlement/reopening, voids and account-deletion maintenance stay enforced.
Guest names are not added to analytics events.

## Validation

Workspace typecheck PASS; all 129/129 mobile test files PASS.
Runtime tests cover both actual Other button callbacks and name confirmation,
correct payer/split selection, scoped guest loading, failed create retention,
manual guest repayment/undo authorization and both directions of owed totals.
SQL regression covers private registry/idempotence, authoritative names, cross-
household denial, no Auth/membership, partial/full repayment and reversal, real-
member impersonation denial, nudge denial and account deletion with shared guest
history retained. Actual isolated PostgreSQL/Auth/PostgREST/Realtime uses all 72
migrations, including successful guest create/list and payer expense over HTTP.
Earlier test fixtures called the retired legacy deletion RPC; the passing test
uses the current service-only prepare/finalize deletion flow. No live account was
used or deleted.

## Rollout status

Migration 202612010003_expense_guests.sql is STAGED ONLY, not applied live. It adds
the expense-only registry and optional recorder field, updates validation and
payment handling, and preserves existing data. Apply after fresh backup/rehearsal,
verify permissions/rollback/history, then distribute a matching client. All
household members should update together: older clients can calculate UUID-based
balances but do not label guest people or show recorder controls correctly.
Native iPhone acceptance remains pending. Test guest payer and split selection,
cent rounding, full/partial repayment/undo, new-draft cancellation, lost-response
retry, rejected membership and balances with consenting disposable fixtures.
No backend deployment, native build, TestFlight distribution or existing-data
mutation was performed for this feature. Build 59 does not contain it.
