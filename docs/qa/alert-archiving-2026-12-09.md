# Alert archive and completed-chore cleanup

December 9, 2026 — canonical main checkout.

Read informational alerts now move immediately from active Alerts into a collapsed
Archive section. The archive remains reviewable, preserves the existing readAt
storage/read receipts, and does not duplicate archived nudges in the unread bell.
Pending chart approvals remain active review actions.

Overdue-chore alerts are filtered immediately when their matching chore is known
to be completed, and removed from stored informational history after chore data
is ready. Both read and unread overdue alerts are removed. Unknown chores during
loading do not cause alerts to be cleared. Other alert types and other users'
read state are preserved. Undoing a completion can generate a fresh overdue alert
through the existing alert-generation path if the chore is overdue again.

Operational/save issues use the separate save-feedback store and remain in active
Alerts while attentionRequired is true. Read all and banner dismissal do not
archive or resolve them. Existing success/resolution behavior clears them.

Verification:

- Real local demo: existing completed-chore overdue alert no longer appears;
  Read all moves an unsettled IOU notice into Archive; expanding Archive shows
  it; unresolved “Couldn't save” issue remains active; reload retains archive.
- Regression program renders the actual Alerts screen with native/network
  boundaries mocked, and checks Read all, archive expansion and issue retention.
- Pure policy coverage: recipient isolation, completed read/unread cleanup,
  unknown-chore loading safety and archived-nudge bell behavior.
- Workspace typecheck and Expo web export passed. Full mobile suite run recorded
  in the commit response.
- No native release or production mutations.
