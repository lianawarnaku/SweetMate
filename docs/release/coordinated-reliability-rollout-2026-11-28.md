# Coordinated points, completion and journal rollout

Prepared November 28, 2026; execution update December 1, America/New_York.

The owner subsequently authorized backend rollout and a replacement TestFlight
candidate. The [December 1 execution record](backend-rollout-2026-12-01.md) is
authoritative for completed stages: fresh backup/isolated restore, restored-live
migration rehearsal, and the four reviewed production migrations are complete.
Existing public records and opening scores matched before commit. Writes are
open and **the completion guard is inactive**. Device acceptance, client/tab
inventory, old-client cutoff and guard activation remain pending. The sequence
below documents the design; historical HOLD wording is not evidence that the
four migrations are still unapplied.

Canonical source is `/Users/lianawarnakulasooriya/Downloads/Homie2-main`, `main`.
App changes are committed at `78bfd4b`; build 57 source is `336a5b8`.
See [the TestFlight record](testflight-57.md) for current delivery status.
Installed phone versions are still unverified; preserve all pending work and
record each device's actual build before acceptance.

Use the [targeted acceptance sheet](reliability-phone-acceptance-2026-11-28.md),
[implementation audit](../qa/completion-conflicts-and-shared-journal-2026-11-28.md)
and [points audit](../qa/concurrent-points-2026-11-28.md).

## Compatibility and remaining rollout gates

| Combination | Behavior / decision |
| --- | --- |
| Old backend + current new client | New writes can include `completion_revision`, absent from the old schema. Not a supported deployment order. |
| Expansion `202611280002` + old/new clients | Now a real, locally tested source stage; column/default normalization only. It does not yet protect conflicting intents. |
| Guard code `202611280003` installed but inactive | Installation alone leaves enforcement off. Compatible writers still need the expansion schema. |
| Guard explicitly activated + old client | Old unversioned completion changes are rejected; preserve the request and require an update/review path. |
| Ledger + version guard + compatible clients | Intended final state; requires isolated integration, device acceptance and explicit deployment/distribution authorization. |
| Coordinated and old uncoordinated web tabs sharing storage | Unsafe: old code can ignore Web Locks and replace the journal. All writers must be upgraded or closed before resuming. |

The version draft was split before its December 1 deployment into expansion, guard
installation and an explicit administrative activation step. Before production,
review the actual target's migration history: never rewrite an applied draft.
Rehearse a forward adaptation if its schema differs from these source stages.

The new server pause is a verified **local database write barrier**, not global
maintenance or enforced tab eviction. It fences protected database mutations,
including old writers, and allows reads/committed receipt replay. It does not stop
old tabs from writing browser localStorage or freeze external services. Isolated real Auth/REST/Realtime rehearsals have passed. Known-writer inventory,
phone acceptance and a supported update/recovery path remain activation prerequisites. Never use disabled RLS, credential
rotation, account removal, household deletion or project replacement as a pause.

Reviewed source order (installation executed December 1; activation pending): install `202611280000_app_write_pause.sql` (open
by default); administratively pause and confirm completion; review backup/data;
install ledger `001`, schema expansion `002` and inactive guard `003`; coordinate
compatible clients/tabs; activate enforcement while still paused; verify; then
separately resume/canary. Installing all four files alone does not activate the
guard or pause writes. Activation is one-way through its administrative function;
disabling it is not a routine rollback.

Operator controls, **for an explicitly authorized target only**, are
`set_app_write_pause(true, 'cutover')`,
`activate_chore_completion_guard('cutover')`, and later
`set_app_write_pause(false, 'cutover')`. Use the database-owner/service-role
workflow privately, a bounded transaction-local lock timeout, and the protected
control/audit read-back. A failed/timed-out pause is not acknowledged. Ordinary
clients cannot call these controls; never put an administrative key into the app.

## Ownership and evidence

The owner approves environment access, build, deployment, distribution and any
intentional old-client cutoff separately. The implementing operator records exact
source/migration hashes and before/after evidence. The owner/testers execute phone
acceptance; the operator verifies canonical rows/receipts in the authorized test
environment. No person is notified automatically by this document.

Keep an execution record with status NOT STARTED / PASS / FAIL / BLOCKED, operator,
Eastern timestamp, environment, source SHA, artifact/build ID and evidence link.
Do not mark a later stage passed based on earlier local fixtures. Private backups,
journals, user IDs and service details stay outside Git/chat; repository evidence
uses disposable labels, aggregate comparisons and redacted results.

## Staged sequence

| Stage | Work after the necessary explicit authorization | Exit gate |
| --- | --- | --- |
| 0. Freeze source | Review only intended fixes and dependencies; preserve unrelated privacy/QA changes. Pin a reviewed commit and file/migration manifest. Confirm no accidental analytics activation, environment, OAuth or website changes. | Immutable candidate identified; no dirty-working-tree build masquerading as a release SHA. |
| 1. Isolated rehearsal | Use a disposable/approved isolated restore, not the managed persona stack or real household. Rehearse the split migration sequence, pause/fencing, grants, old/new payloads and real Auth/PostgREST/Realtime responses. | Intermediate/final compatibility, data comparisons and recovery procedure all pass. |
| 2. Device candidate | Only on a later explicit build/distribution request, prepare an internal candidate against an approved device-accessible isolated backend and run every required targeted phone/browser case. | Recorded device/build/configuration evidence and zero unresolved data-integrity failures. |
| 3. Production expansion | With separate production deployment approval, install the pause capability, pause/verify affected writes, make/restore-test a fresh private backup and capture invariants, then apply only reviewed ledger/expansion/inactive-guard stages. Do not run a blanket push of pending migrations. | Opening balances/records preserved, schema present, guard still inactive, no unrelated migration/configuration applied. |
| 4. Coordinate clients | Under separately authorized distribution, get the compatible candidate installed and web code reloaded; retain the write pause. Inventory known accounts/devices/browser profiles/tabs, pending work and inaccessible offline writers. | Every allowed writer is compatible; old same-origin tabs are closed/reloaded; remaining old writers are safely fenced with an accepted recovery path. |
| 5. Activate and canary | With explicit cutoff/activation approval, enable the reviewed guard; verify admission/version behavior using only disposable canary records. Then open writes to the agreed small cohort. | Targeted production-canary checks and invariant comparisons pass before broader access. |
| 6. Observe then expand | Owner chooses the observation window/cohort and reviews pending/conflict/deadlock/receipt/data signals. Expansion needs an explicit go decision. Public store submission remains a separate action. | No stop condition; operator/owner record sign-off for each expansion. |

An isolated candidate with a different backend URL is evidence for the same source
under that configuration, **not acceptance of a production-configured binary**.
Record that difference. The eventual production candidate must match the pinned
source and receive its own controlled sign-in/network/canary acceptance. No staging
project, paid plan, native artifact or production candidate is created by this plan.

Do not claim stages 3–5 are seamless. A bounded interruption may be necessary;
its duration, affected writes and permitted readers must be rehearsed and accepted
before scheduling. Do not allow a prolonged mixed-writer interval and call the
conflict fix active. If clients or a backup cannot be ready in the agreed window,
abort before activation and keep the pause/recovery path truthful.

## Preservation and preflight inventory

Before a later cutover, establish fresh authorized evidence rather than reusing
historical counts of 16 households/20 memberships/20 accounts. Capture:

- Account, household and active/inactive membership counts and identities privately;
  per-household saved total/weekly score vectors; canonical chores and completed
  history; expense amounts/payments/activity; shopping/borrowing records and order;
  essential preferences and other unrelated snapshot fields.
- Snapshot JSON shape, missing/noninteger scores, duplicate roommate IDs, unknown
  identities, deleted-member aliases and rollback-blob vs normalized chore coverage.
  Stop on unexplained anomalies. Do not silently coerce, erase or re-seed records.
- Generic and expense pending/rejected queues on each known device/profile.
  Reconnect and confirm legitimate old work before the pause where possible. An
  unavailable offline device is an unresolved inventory item, not “zero pending.”
- A fresh private database backup and verified isolated restore. Record separately
  what is covered for Auth, Storage objects, settings, functions/secrets and
  schedulers; a database dump alone is not full-service recovery.

The ledger seeds opening totals, not a reconstructed history. Migration must not
reset scores, replay old completions, change roommates or infer missing bonuses.
Historical `legacy_opening` undo retains the previous base-to-assignee rule;
exact original recipient/bonus reversal applies to newly recorded awards. Weekly
scores keep their present accumulation behavior; no new weekly reset is included.

After each phase, compare the same invariants using a consistent paused boundary.
Separate explicitly created canary changes from preserved real records. Counts
alone are insufficient: matching totals cannot prove a missing household/item or
changed payment was preserved.

## Unsynced work and tab transition

1. Inventory the exact account, device/profile, client version, origin and pending
   work privately. Never solve this by clearing storage, uninstalling, signing out
   merely to reset queues, replacing accounts or deleting a household.
2. Finish a normal confirmed sync on compatible old state when possible, then close
   every old writer for that origin/profile. Do not leave a hidden/background old
   tab alive next to the new code. Reload only after its state is preserved.
3. Unconfirmed operations keep their original IDs and payloads. Never rewrite a
   saved request/version under an existing operation ID: server hashes/receipts
   depend on the original content. Do not blindly retry unversioned requests after
   cutoff or silently give them a newer version.
4. When legacy work is rejected under the new contract, retain it for review;
   refresh canonical state, establish whether the original receipt committed, and
   let the user choose a new intent under a new ID only if still needed. Verify
   payments by receipt/activity, not merely by equal amounts or form dismissal.
5. Rehearse this procedure first with disposable pending/rejected queues, including
   large atomic batches and the financial outbox. Define a private support path
   before allowing inaccessible old devices to reconnect. A closed tab's completed
   journal write survives; unfinished storage writes/forms are not guaranteed.

## Stop conditions, containment and recovery

Immediately stop cohort expansion and use the verified write pause if any score
delta, identity, membership, receipt, payment or unrelated record differs
unexpectedly; journals disappear; stale intents are automatically resent; an old
writer bypasses the policy; peers wait indefinitely after closure; or failures
cannot be attributed/recovered. Preserve database/journal evidence and last known
good source/artifact; do not repair real rows by guessing.

| Failure point | Safe default response |
| --- | --- |
| Before any migration commits | Leave existing service/candidate in place; keep backup/evidence and resolve the prerequisite. |
| A migration transaction fails | Verify rollback and migration history. Earlier files may already have committed; do not assume the whole sequence rolled back or re-run the opening-balance migration blindly. |
| Expansion committed, guard not activated | Hold writes/distribution and preserve additive schema/ledger. Investigate a reviewed forward correction; do not drop seeded tables or reset scores. |
| Guard or candidate fails after activation | Pause affected writes, retain versions/receipts/ledger and use a reviewed compatible forward fix. Do not merely roll the app/web code back to an uncoordinated/unversioned client or disable the guard. |
| Backup restoration considered | Obtain a separate recovery decision and reconcile every legitimate post-backup write first. Restoring an old dump over live data can erase valid activity; it is not the routine rollback. |

For any production incident, the owner approves consequential recovery changes.
No irreversible repair, new release, vendor message or destructive command is
authorized by this document. The rehearsal must establish how to pause/resume
without weakening authorization and how to reconcile receipts/journals before
operations are reopened.

## Go/no-go record — updated December 1

- [x] Pinned source and target-specific review of split migrations/pause; signed candidate inspected.
- [x] Fresh backup/restore, opening data-shape review and transactional invariants passed.
- [x] Real isolated Auth/REST/Realtime compatibility (including ES256) and legacy-queue rehearsal passed.
- [ ] Targeted phone and same-origin browser acceptance completed.
- [ ] Account/device/tab inventory, inaccessible-writer handling and cutoff approval.
- [ ] Build/distribution and production expansion authorized/executed; activation/cutoff remains gated by client inventory and acceptance.
- [ ] Canary scope, observation window, stop owner and forward-recovery path recorded.
- [ ] Broader rollout sign-off; public submission remains separately controlled.

Public-launch reminder: Google audience publication was verified complete in the
November 28 handoff; branding and Calendar/Tasks scope verification plus the real
demo remain open. Do not repeat publication, create another reminder or require
the deferred video for this documentation work. The candidate enables separately consented name analytics via its production
build flag; collection still requires the separate user opt-in. PostHog deletion
stays pending. These independent workstreams are not toggled by
the reliability rollout.
