# Expenses and Borrow: SweetMate reminders

Implemented on canonical main; production has not been changed and no native release was started.

## Behavior

- Expenses become outstanding seven local calendar days after database creation. Only the debtor receives push nudges, for their remaining unpaid share. Payers can see outstanding amounts in-app.
- Borrowing becomes outstanding two local calendar days after the return date, or fourteen days after borrowing when no return date exists. Only the borrower receives push nudges. Private borrowing never becomes visible to another account.
- Shared eligibility runs on the server for both in-app lists and the push worker. Membership, settlement, voids, repayments, returns, switches and snoozes are rechecked before dispatch.
- Separate opt-ins default off. Enabling SweetMate reminders does not enable housemate nudges. Existing iPhone-only push policy remains; web and Android retain in-app reminders.
- One combined nudge per account per rolling seven days, across households and devices. Send window: 10:00–17:59 in the saved timezone. First use starts a seven-day notification grace period.
- Remind me later stores a private seven-day snooze and leaves the item listed. Only recipients may snooze. Changes require acknowledgement and are not replayed later through the offline queue.
- Generic push copy excludes names, titles, amounts and household details. A single current item opens its own details; multiple items open the outstanding list, including other active households.
- Up to three outstanding cards initially, with Show more; cards sit inside the screens' scrollable lists.

## Delivery and rollout

Apply `202612050003_outstanding_reminders.sql` after the previously prepared migrations. Deploy Edge Function `outstanding-reminders` using the existing private `NUDGE_PUSH_WORKER_TOKEN` and optional `EXPO_ACCESS_TOKEN`. The existing vault entries `nudge_push_project_url` and `nudge_push_worker_token` authorize the fifteen-minute scheduler. No new public endpoint is unauthenticated: the function verifies that worker token itself (`verify_jwt=false` supports that private token).

Claims are consumed before attempting Expo delivery. Ambiguous transport failures are deliberately not retried, preserving the at-most-once weekly policy; a failed attempt can therefore miss that week's nudge. Expo acceptance is recorded as sent, not claimed as confirmed device delivery. Ten accounts are claimed per invocation to bound worker time. No real pushes were sent during local QA.

Ship an explicitly authorized native release after deployment. Verify opt-in/OS denial, background delivery, cold-start routing, snooze from another device, logout/account switching, and timezone changes on a physical iPhone before distribution.

## Verification

- Full mobile suite: 148 test programs; workspace typecheck.
- New worker tests: live eligibility, generic payloads, current device token, ambiguous failure, and no duplicate send.
- New store tests: late reads across accounts, logout during save, acknowledgement, failed saves, simultaneous snoozes and independent opt-ins.
- Existing push policy tests extended for independent registration and notification ownership checks.
- SQL regression: thresholds, partial payments without age reset, private borrowing, outsider isolation, grace period, weekly cap, snoozes, opt-out after claim, returns, settlement and grants.
- All 78 migrations replayed from scratch in disposable PGlite; actual SQL regression also passed in isolated local Supabase.
- Live browser: expense snooze persisted through reload; View expense opened the correct item; borrowed-item snooze and Mark returned removed eligibility; both opt-ins initially off. QA entries used clearly identified temporary fixture IDs and were cleaned up afterward.
