# Intermittent household save warning

Canonical main; isolated six-person QA preview updated. No production migration or native release was performed.

## Diagnosis

The observed household snapshot requests were reaching the server and receiving successful 201 receipts. The surrounding household autosave had a separate timeout which could expire while the durable operation was waiting behind older queued writes. That produced a false failed-save warning even when the operation subsequently committed. Repeated render/realtime saves could overlap, and the outer save tracker reused the journal's `household-state` key, allowing unrelated status transitions to replace each other.

## Fix

- Coalesce concurrent snapshot calls into one in-flight operation per account/household.
- After acknowledgement, persist a newer local snapshot if one arrived during the write; do not drop that change.
- Compare JSON object content independently of property insertion order. Keep meaningful array order and all original pending request payloads/IDs.
- Let the durable journal's bounded per-request network timeout own journal sends. Do not impose an outer timeout on time spent waiting in its queue.
- Track the outer snapshot under `household-snapshot`, separately from the journal's `household-state` failures. Chore point projection recognizes both outstanding states.
- Read current normalized-storage readiness during the flight, and retain account/household fencing.

No pending attempts were discarded or archived to remove the warning. Temporary diagnostic logs were removed. Genuine save failures remain visible and retryable.

## Validation

148 mobile test programs and workspace typecheck passed. Added regressions execute the real snapshot callback: 100 simultaneous callers share one write; a newer state is persisted once after the first acknowledgement; reordered JSON creates no extra save; durable writes cannot acquire the outer queue-wait timeout. Journal regression retains the original operation ID/request for equivalent objects. Existing retry, lost-acknowledgement, ordering, account-isolation and chore-point tests pass.

Live six-person QA uses Liana, Sumi, Roha, Esha, Shay and Safa. Verify restored sessions after existing queues finish, both in the six-pane launcher and separately when a browser frame is transitioning. Phone rollout still requires the owner's explicitly authorized native release.

## Follow-up: fresh queued writes and all-six UI tests

Found and fixed the equivalent overlapping/outer-timeout behavior for chore writes, retaining newer edits after acknowledgement. Fresh journal admission also published a non-saving state before its first network attempt; the feedback adapter incorrectly treated that as failure. Operations now persist an actual failed-attempt marker, and feedback distinguishes pending admission from observed failure. Genuine network failures and server rejections remain visible. Regression tests cover both paths.

Live Chrome tests added and edited one chore and one expense for each of Liana, Sumi, Roha, Esha, Shay and Safa. Expense totals changed from $6 to $12; all five allocations updated from $1.20 to $2.40. Each preview was refreshed and edited records remained saved with no warning. Database verification confirmed six edited chores and six edited expenses, each expense and its allocations totaling 1200 cents. Named QA records remain in the isolated test household.

Re-exported the web build and restarted the launcher with source label main-six-save-verified-v3. Reloaded the user's existing in-app six-pane launcher; all six panes loaded with zero save-feedback notices. One intermediate household restoration timeout cleared on reload. Screenshot: /tmp/sweetmate-save-warning-verified.jpg. Final workspace typecheck and all 148 mobile test programs passed. No production or native release.
