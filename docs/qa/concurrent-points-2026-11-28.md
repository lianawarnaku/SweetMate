# Concurrent chore points: reproduction and transaction design

November 28, 2026. Source baseline: canonical `main`, `ddbacfc`.
Status: **independent-write accounting fix implemented and tested locally; not deployed**.
No production data, preview fixtures, provider settings or installed builds changed.

Later follow-up: [completion conflict versions and shared-tab journal coordination](completion-conflicts-and-shared-journal-2026-11-28.md)
are now also implemented locally, including the separate financial outbox. That
report supersedes the earlier remaining-work statements below for those two gaps;
deployment and physical-device acceptance are still held.

## Implemented follow-up

`202611280001_transactional_chore_points.sql` makes score authority a private
server balance/award ledger. Completion transitions and balance deltas commit in
the same transaction as chore writes. Existing clients keep their chore write
path; a server trigger projects canonical scores into the existing household
snapshot and replaces stale client totals. No new client cutoff/header is needed
for this accounting correction. Incoming chores still require the existing policy.

The migration copies saved totals and weekly totals as opening balances without
recomputing them. Completed rollback-blob identities are remembered so later
bootstrap does not double their opening reward. For new transitions, pickup
credits the completing actor with base plus 25 when they differ from the assignee.
An award stores its original amount and recipient. Undo reverses that award once,
even after reassignment/point edits; same-state writes do not award again. A second
actor completing an already-completed row cannot relabel the first actor's work.
Deleting a chore retains earned history. Account deletion clears the auth user
reference, keeps the existing deleted-member alias and retains shared balances.

`chorePointsRevision` counts awards plus reversals, increasing across transitions.
The app accepts canonical scores while a household save is pending, ignores older
score revisions and scopes revision comparisons to account/household. It preserves
the old behavior when talking to an unmigrated backend. Immediate check animations
are unchanged. No design/presentation work or native export was performed.

Historical completed rows have no verified original reward receipt. Their seeded
`legacy_opening` entry preserves the **previous undo rule** (base points to the
assignee). It does not invent an old pickup recipient/bonus or retroactively fix
historical scoring mistakes. Future awards have exact stored reversals. Weekly
points retain their existing accumulation behavior; no weekly reset was introduced.

The original RPC/revision proposal below remains design history. This patch fixes
independent score snapshot races through transition triggers; it does **not** add
compare-and-swap completion commands. Different devices sending contradictory
complete/undo intents still resolve through chore writes; stale intent semantics
and the cross-tab journal are separate remaining reliability work. Server revision
guards below refer to the original proposal, not an implemented chore-command API.

## Local verification of the implementation

Run the new real-session regression with dependencies installed outside the repo:

```sh
npm install --prefix /tmp/sweetmate-points-db embedded-postgres pg --no-audit --no-fund
node scripts/chores/test-points-concurrency.mjs /tmp/sweetmate-points-db/node_modules
```

It starts a new disposable PostgreSQL on loopback port 55483, replays historical
migrations, applies the new migration to disposable records, uses independent
connections and removes its own database on exit. It never connects to production
or resets the existing local QA stack. Real PostgreSQL coverage passes:

- Independent members in both commit orders, same-recipient simultaneous writes
  and stale whole-household snapshots after both completions.
- Same chore/actor repeats and two actors completing the same chore; a single
  canonical award/author. Genuine `execute_app_operation` concurrent receipt replay,
  lost-acknowledgement retry, changed-payload rejection, old receipt after undo.
- Pickup, full reversal after points/assignee edits, repeated undo, a new completion
  cycle, rollback of chore/award/balance together and completed row recreation.
- Preserved opening totals, completed rollback-blob import without double points,
  unrelated snapshot data, direct ledger denial, forged actor/reward attempts,
  removed-member RLS and the actual account finalizer retaining anonymized scores.

Workspace typechecks and **118/118** mobile test programs passed, including a new
real `applySharedState` callback test for pending-save delivery, out-of-order
responses, unversioned caches, undo, membership and household scope. Full ordered
migration replay and existing unchanged-chore, replacement-anchor and stale-chart
SQL regressions are checked separately with Supabase extension scheduling
substituted. The migration harness needed an updated valid invitation fixture and
the confirmed Auth columns used by current admission rules; production rules were
not weakened. Actual cron scheduling is outside that substituted harness.

## Rollout still held

The SQL file is **local source only**. Do not run it against production or the
managed browser preview until a separate deployment instruction and isolated
restore/data-shape review. Back up and inspect opening snapshot/chore coverage,
including historical award ambiguity, before cutover. Malformed historical score
values must fail review rather than be silently rewritten. Existing real accounts,
households and data remain untouched. Native/Realtime network acceptance remains
open. No purchase, build, OTA, distribution or release occurred. PostHog deletion
remains pending and was not rechecked or resubmitted during this fix.

## Original pre-migration reproduction

Run from the canonical root:

```sh
pnpm --filter @workspace/mobile exec node --experimental-strip-types lib/choreSaveRetry.test.ts
```

The additional characterization executes the actual `setChoreCompleted` callback
extracted from AppContext, with two independent household views. Both start with
the owner on 10 points and the other member on zero. Each completes a different
chore, worth 5 and 7 points respectively, before receiving the other's update.
Both captured mutation batches contain only their changed chore and a full
roommate-score snapshot. Applying both batches produces:

| Commit order | Owner points | Member points | Expected |
| --- | --- | --- | --- |
| Owner, then member | 10 | 7 | 15 / 7 |
| Member, then owner | 15 | 0 | 15 / 7 |

Both chore rows remain completed. Replaying either operation with a simulated
receipt does not restore the missing reward. Weekly points have the same snapshot
write path. This is a deterministic callback/request-semantics reproduction, not
a simultaneous PostgreSQL-session or physical-device test. Its assertions
deliberately characterize the **known failure**; a passing program does not mean
concurrent accounting is safe. Replace those assertions with the correct combined
balances when the implementation changes.

`execute_app_operation` commits a batch and its receipt atomically, but locks by
actor and operation ID. Different operation IDs/accounts do not share that lock.
Even serial SQL execution of stale replacement snapshots loses a reward. Locking
the existing snapshot write alone therefore cannot repair this race.

`guard_legacy_chore_scores` only rejects clients missing the
`single-obligation-v1` policy header. Clients with that header can replace scores;
the header is a compatibility signal, not a grant of accounting authority.

## Original proposed server contract (design history)

Use an authenticated `set_chore_completion` RPC with household ID, chore ID,
operation UUID, desired completion state and expected completion revision.
Pickup is an explicit intent, never a client-supplied reward amount or recipient.
Derive the actor from `auth.uid()` and check active membership and the actual
completion/undo permission after taking locks. Follow existing expense mutation
patterns for request hashes, receipts and expected revisions.

Acquire a household transaction lock before reading membership, chore state,
receipt and balances; use the same lock order for removal, chart replacement and
other mutations that can invalidate this state. Lock the chore and relevant
balance rows consistently. In one transaction:

1. Verify current membership even when returning a past receipt. Reject reuse of
   an operation ID with a different request hash. A valid identical retry returns
   the committed result without emitting another award or analytics event.
2. Validate the expected revision. A distinct stale request must not undo a newer
   completion cycle. An identical receipt replay is separate from revision checks.
3. If the desired state already holds, record a no-op result; do not award twice.
   On a real transition, advance the revision and update completion metadata.
4. Record an immutable award entry for the completion cycle, including recipient,
   amount, server time and household-local week. Derive ordinary/pickup eligibility
   and reward from canonical data. Undo reverses the recorded entry once, including
   its original pickup bonus, recipient and weekly bucket, even after reassignment
   or a change to the chore's point value. Do not recalculate the old reward from
   mutable chore fields.
5. Update canonical member balances by server-side addition/subtraction, store the
   receipt and commit. Any failure rolls back chore, ledger, balances and receipt.

Expose balances and a revision through member-readable RLS-protected rows or an
RPC. Deny ordinary clients direct ledger/balance writes. Scope every lookup and
constraint by household and preserve historical awards after chore deletion;
account deletion must retain required shared history without a user FK cascade
silently removing the accounting record. Reuse existing service maintenance
boundaries rather than exposing a general client bypass.

## Client integration and compatible rollout

Keep immediate check/jiggle feedback. Journal the explicit command before network
send; queue rapid complete/undo commands so each uses the acknowledged revision
of its predecessor. Reconcile optimistic balances against the returned canonical
balance revision, then reapply still-pending local intents. Ignore older realtime
balance revisions. Conflicts need visible recovery rather than indefinite silent
retry. Generic chore sync must not rewrite authoritative completion fields after
the RPC; generic household snapshot saves must not overwrite canonical scores.
Ensure recurrence materialization and undo still preserve the single-obligation
constraint inside the transaction.

Build 54 already uses the current chore-policy header. Introducing another header
alone cannot make its absolute score snapshots safe. Before rollout, choose and
test an explicit compatibility policy: move completion authority to the RPC and
reject unsupported old-client completion writes with an actionable update error,
or implement a server adapter that translates old chore transitions into the same
ledger while ignoring their score snapshots. The latter needs separate tests for
its two-request chore/snapshot path, pickup ambiguity and delayed retries. Do not
deploy a partial ledger that still permits snapshot writes to overwrite it.

Baseline existing balances once under the household lock, preserving both total
and weekly values. Treat them as opening balances, not inferred historical awards:
current chore rows cannot reconstruct deleted work or old bonuses. Specify weekly
rollover semantics before introducing buckets; current `weeklyPoints` increments
alongside totals and this audit found no rollover in AppContext. Backfill and
cutover must be idempotent and verified on an isolated restore before production.
No migration or old-client cutoff is authorized by this design document itself.

## Required acceptance before declaring the race fixed

- Actual independent PostgreSQL sessions: two different chores for one recipient
  and for two recipients, both commit orders, and two actors completing one chore.
- Identical retry/lost acknowledgement, mismatched operation-ID reuse, repeated
  desired state, and stale complete/undo/complete cycles from another device.
- Pickup followed by undo; reassignment/point edits between completion and undo;
  week boundary/timezone changes; deleted chore/member/account history.
- Removal/restart/chart apply racing completion; outsider access; direct-table
  writes; forged actor, recipient, points and policy headers.
- Legacy build payloads, generic cache writeback, recurring occurrence constraints,
  offline reopen/retry and out-of-order realtime delivery.
- Same-account tabs must share a transactional journal or be explicitly prevented
  from concurrently draining independent copies. A server ledger fixes reward
  authority but does not fix cross-tab journal loss by itself.

Physical iPhone and real provider acceptance remain on the existing release sheet.

## Earlier reproduction-only verification

Workspace typechecks passed. All **117/117** mobile test programs passed,
including the explicitly labeled known-bug characterization above. No runtime
app code changed. The passing suite does not close the concurrency release gap.
