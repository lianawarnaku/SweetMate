# Chore visibility and undo consistency — December 6, 2026

Prepared on canonical main after TestFlight 65. These fixes are source changes;
no new native build, backend migration, live household mutation or completion-guard
activation was performed. Physical iPhone acceptance is not claimed.

## Changes

- My Sweet detects an owned occurrence changing from completed to incomplete,
  including while the Home tab remains mounted behind Group. It cancels stale
  completion animation, expands the chore section, reveals compacted overdue
  rows and selects Today, the future scheduled day or Archive as appropriate.
- Recently completed future chores are included in My Sweet Completed even when
  their due date has not arrived. Completed is based on completion time.
- Missing, invalid, future or expired completion timestamps cannot keep a checked
  row in active/completed lists indefinitely. Metadata edits do not restart the
  completion window; no invented completion timestamp is written.
- Both screens' calendar displays apply the same 24-hour completion retention.
  They project the full saved recurrence history first, then filter display rows,
  preserving future rotation and preventing phantom unchecked replacements.
- Saved completion records remain intact for undo, synchronization and recurrence
  calculations. Historical unchecked occurrences may remain visible in Calendar.
- My Sweet and Group Archive both contain unfinished/skipped review records and
  exclude completed records, including contradictory completed+skipped records.
  Skipped rows in My Sweet are labeled as skipped history and cannot be checked.
- Screen clocks refresh on tab focus, foreground, changed snapshots and exact
  expiration timers. AppProvider retains a navigation-free clock. Today checks
  use household dates; screen-only focus subscriptions do not require navigation
  inside the global provider.
- Newer completion revisions beat stale checked responses in realtime events,
  missed-event snapshot recovery and legacy household snapshots. Missing legacy
  revisions are treated as version zero; newer canonical revisions still win
  when device timestamps disagree. Confirmed deletions remain respected.
- Repeated overdue grouping uses chore identity on both tabs rather than grouping
  unrelated chores solely because their titles match. Retention wording says
  24 hours instead of the obsolete seven days.

## Regression coverage

| Case | Expected result |
| --- | --- |
| Undo own chore from Group while Home is on Completed | Same unchecked occurrence appears in My Sweet Today |
| Undo while overdue rows are compacted | Reopened row is revealed rather than tucked behind Show all |
| Undo future work | My Sweet opens its scheduled day; dates and ownership unchanged |
| Undo a chore more than seven days overdue | My Sweet opens Archive; no seven-day policy bypass |
| Undo a past daily recurring turn | Missed turn remains discoverable in Archive; today's separate obligation stays intact |
| Undo somebody else's assigned chore | It does not become your personal chore or change your Home filter |
| Future chore completed early | Appears in My Sweet Completed for its actual completion window |
| Completion just before/exactly at 24 hours | Visible before the boundary; hidden at the boundary |
| Missing/invalid/future completion time | Hidden from checked active lists/calendars; stored record preserved |
| Old completion edited recently | updatedAt does not renew the completion window |
| Completed+skipped cached record | Does not appear as checked work in Archive |
| Old checked calendar occurrence | Hidden after 24 hours in both calendar displays; not regenerated as unchecked |
| Future calendar preview / shopping calendar item | Preserved; chore retention does not change shopping behavior |
| Invalid cached completion time during calendar derivation | No date-formatting crash before display filtering |
| Prior-week unfinished occurrence on Monday | My Sweet may carry it over; Group main remains limited to its current week |
| Household/device timezone difference | Today follows the household date, not UTC midnight |
| Background timers missed / retained tab revisited | Expiry and household day refresh on foreground/focus |
| Stale versioned or unversioned checked response after undo | Newer undo retained, including after acknowledgement |
| Genuine newer canonical completion with older device clock | Newer revision accepted |
| Confirmed remote deletion | Deleted occurrence stays deleted |
| Database row round-trip and points reversal | Undo survives serialization; original reward is reversed once |

Coverage is in choreVisibilityConsistency.test.ts, choreLifecycleClock.test.ts,
homeCalendarScreen.test.ts, choreSaveRetry.test.ts, choreSync.test.ts,
chorePointProjection.test.ts and calendarItems.test.ts, plus existing lifecycle,
recurrence, timezone and permission suites. Workspace typecheck and all 153 mobile
test programs passed. Web export is recorded separately in the task validation.

## Expected differences that remain

My Sweet Today is a personal unfinished-work view; Group main is a household
Monday–Sunday view including saved future work. Their totals need not match.
A chore due long ago but completed recently may appear checked for up to 24 hours
from completion. Undoing somebody else's assignment does not silently reassign
it. A skipped prior recurring turn is history rather than a second active debt.

## Phone acceptance on the next explicitly requested build

1. Leave My Sweet on Completed, switch to Group and undo one of your due chores.
   Return to My Sweet: verify Today is selected and the same row is unchecked.
2. Repeat with future and archived fixtures; verify the appropriate view opens.
3. Check both calendars and the main Group list around the 24-hour boundary.
4. Background/reopen and switch tabs after the deadline; verify no stale checked
   row remains. Confirm old records are still available in undo history.
5. Repeat with airplane-mode saves and a second consenting device; verify a stale
   response cannot re-check the undo or change ownership/points unexpectedly.
