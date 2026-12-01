# Boxy chips and action audit — December 1, 2026

## UI changes

Create/Edit IOU now shares household setup's 6-point corner radius, solid neutral grey choice fills, accent selection rim, 44-point minimum target and Inter uppercase chip typography. This covers categories, payer, split participants, Other, and equal/custom allocation. Payer and split controls have explicit radio/checkbox state and selected checkmarks. Avatars retain their identity colors; financial amounts and form fields retain their existing styling.

Borrowing owner/borrower/Other choices use the same tokens and selected checkmarks. Names wrap within the available form width instead of hiding options in horizontal strips. Chip widths are bounded by the form. Shared chore filters also use the boxy silhouette and chip typography while retaining their existing accent-colored filter treatment.

No transaction, calculation, permission or persistence rules were changed for these visual updates.

## Audit scope and evidence

The audit executes current source callbacks/components with controlled dependencies and real isolated service/database regressions. This is not a claim that every visible phone button was physically tapped. No native/web release build or new browser export was started. The ambient localhost preview was not listening, so it was not counted as a current-source visual test.

| Area | Checks and limits |
| --- | --- |
| Settings and navigation | All drawer destinations, close/dismiss paths, section anchors, tab taps/hold/drag, hidden-tab recovery; actual controlled runtime tests. |
| IOUs | Create/edit, payer/participants/Other, allocation validation, details/modal handoff, repayments/reversal/settlement/reopen/void/restore, pending-save recovery, permissions, stale version conflicts. Named external-person HTTP create/list and access isolation use real isolated PostgREST. |
| Borrowing | Editor validation, owner/borrower/Other, privacy, failed-save retention, stable retry, return/history and scope isolation. SQL verifies shared/private reads and deletion history. |
| Chores and setup | Home choices and setup navigation, chart proposal/review/restart, manual chores, complete/undo, permissions, points, recurrence/date/timezone rules, random-task claims, celebration transition gating. |
| Shopping | Add list/item, stable saves/retry, reorder/completion/undo, calendar edits and removal, assignment/pinning and list-to-expense behavior covered by current regressions. |
| Accounts and providers | Auth startup/recovery, password screens, invitation controls, account-deletion cancellation/wrong-account/failure preservation, per-user cleanup. Google controls/provider outcomes use substitutes; real Google/Apple consent and email delivery remain unverified. |
| Notifications | Collapsible one-switch panel, permission launcher adapters, opt-outs, nudge authorization/deduplication/actionability and legacy quiet-hour removal. APNs, sounds and locked-screen taps require a phone. |
| Reliability | Real Auth/REST/Realtime isolation, sign-in/refresh/signout, write pause, guarded complete/undo and points convergence, stale conflicts, membership revocation, stable receipt replay, 422 save recovery and batch rollback. Provider process-kill/restart tests use fake upstreams on loopback. |

Verification:

- Workspace typecheck: passed.
- All 131 mobile test files: passed.
- 13 SQL suites run against a fresh 73-migration isolated database; the remaining random-task SQL suite passed transactionally on the existing local QA database with real pg_cron. The fresh fixture deliberately substitutes extension scheduling.
- Random-task independent concurrent claims and idempotent draw: passed; its newly-created fixtures were cleaned up.
- Real isolated Auth/PostgREST/Realtime with ES256 sessions, external expense people and constraint recovery: passed, including the final combined run with all 13 isolated SQL suites.
- Final combined private service evidence: `/var/folders/p5/03v61xrd27qgn88g8w87k_k00000gn/T/sweetmate-isolated-services-b1tzG5/verification.json`; `passed: true`, 73 migrations, 3 disposable Auth users, 5 member events and 0 outsider events.
- Isolated REST rollout safeguards: passed.
- Account-deletion client and backend runtime checks with controlled dependencies: passed.
- Actual provider-handler SIGKILL/restart/replay checks: 3 mutations × 3 checkpoints passed, no external network.

## Harness corrections and prior failures

The legacy local QA database has not received the current completion, notification, guest and constraint-recovery migrations. Running the new suites there initially produced five schema/function/old-behavior failures. No migrations were applied there; the current-source suites were verified in a new disposable database instead.

The isolated harness originally installed its member-read grants only after optional SQL tests, and lacked baseline household/borrowing SELECT grants present in the existing local Supabase project. Those narrowly scoped fixture grants now run before SQL tests. RLS remains enabled and the suites verify outsider/private-row denial. No production grant changed.

The chart-restart regression originally seeded a member's completed chore while signed in as the host. The current points guard correctly rejected it. Its fixture now seeds that completion as the actual member and restores the host identity before testing review operations. The guard and application behavior were not weakened.

## Remaining acceptance

Physical iPhone layout, long-name/large-text appearance, touch gestures, IOU keyboard/accessory animation, Reduce Motion/Transparency, native tab glass and celebration rendering need device acceptance in the next explicitly authorized build. Live Google/Apple authorization, mail links, APNs delivery/background/lock-screen behavior and real phone-settings return paths remain separate. Do not sign out, reinstall, clear storage, or alter the owner's real household for these checks.

Existing data is preserved. Production APIs, production records, pending PostHog deletion, App Store Connect and public release were untouched. The previously staged guest and notification migrations remain undeployed.
