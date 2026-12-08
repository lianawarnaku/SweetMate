# Retire optional calendar Busy sharing

The owner could not find this setting in TestFlight and requested its removal.
It was a calendar-derived roommate availability badge: a conditional toggle in
the Google calendar/list selection sheet, with Busy until… under Group members.
It was unrelated to Google import permissions and is not required in the demo.
The code showed it only after source loading and with a selected household; the
reason it was missing on the owner's phone was not observed.

Removed the toggle, sharing reads/mutations, 20-second availability polling, Group
badge and unused status component. Private Google imports and local task editing
remain, as do the separate manually selected household moods.

Applied migration `202612080001_remove_schedule_busy_sharing` to production
`eqnogaftebuqfwwelbdx`. Existing Busy-sharing preferences were all off. The
compatibility setter now always stores false, and authenticated member activity
RPC calls return zero rows without consulting imported data. Membership checks
and anonymous denial remain. Old app builds cannot re-enable Busy sharing.
No calendar entries, tasks or account connections were deleted.

The normal CLI db push dry run failed password authentication. Management API
query access succeeded; only the new migration was pending. Applied that exact
migration and recorded its version/statements in the migration ledger in one
transaction. Postflight verified disabled output/enablement, no enabled flags,
ledger entry and preserved authenticated/anonymous privilege boundaries.

Workspace typecheck and 154/154 mobile test programs passed. The updated source
picker test confirms the retired toggle is absent while Calendar selection works.
Web export passed. The privacy-policy source and review guidance were updated;
the website source has not been published by this task.

No native/TestFlight build was started. Build 68 retains its old settings UI until
the next explicitly requested release, but the backend no longer returns Busy
availability. The verification recording needs no Busy-sharing step.
