# Local rollout safeguards: staged enforcement, pause and legacy recovery

November 28, 2026, America/New_York. **Implemented and exercised only in a newly
created disposable loopback PostgreSQL database. Nothing deployed or built.**
Canonical `main` remains based on `ddbacfc` with existing uncommitted work
preserved. Neither the existing local QA stack nor production was migrated/reset.
Real accounts, households, browser storage and analytics history were untouched.
PostHog deletion remains pending; no vendor deletion/recheck was issued here.

## Actual stages now present in source

| File | Installation effect | Default state |
| --- | --- | --- |
| `202611280000_app_write_pause.sql` | Private controls/audit and statement-level write barriers on household-scoped public tables, households, app receipts and account-finalization transaction markers | Writes open, completion enforcement off |
| `202611280001_transactional_chore_points.sql` | Existing prepared ledger/opening balances; registers its new private accounting tables with the pause barrier | Does not activate a pause or completion cutoff |
| `202611280002_chore_completion_versions.sql` | Column/default plus normalization of omitted composite-insert versions | Expansion only; no strict version check |
| `202611280003_chore_completion_guard.sql` | Installs strict guard code/trigger and restricted activation function | Guard remains inactive until explicit activation |

Only the still-unapplied local drafts were split. If any target environment has
already applied an earlier draft, inspect its actual schema/history and prepare a
forward migration rather than rewriting applied history. Do not run a blanket
production migration push based on this report.

## Write pause behavior and boundary

`set_app_write_pause(boolean, reason)` is executable only by the database owner
or the service role; ordinary authenticated/anonymous callers cannot execute it
or edit/read the private controls/audit. Even the service role has no direct
control-table UPDATE grant. Allowed reasons are fixed operational labels, not
free-text user content. State transitions append a private timestamped role audit.
Repeated requests for the same state are idempotent.

Every protected INSERT/UPDATE/DELETE/TRUNCATE statement takes a shared transaction
advisory lock and checks/locks the private control row. Pause takes the exclusive
counterpart: it waits for earlier participating transactions to finish before
reporting success. Later participating writes wait, then fail while paused.
Row locking also rejects stale repeatable-read transactions instead of allowing
them to see an old “open” snapshot. Triggers run for zero-row/unchanged statements
too. Client headers/GUCs, `auth.uid()=null` and privileged data writes do not bypass
the barrier. Database-owner DDL remains an administrator responsibility.

Reads are not paused. Already committed generic and financial receipt replays are
reads and still return their original results without another effect. Auth-session
tables are outside the protected public-table set. Actual managed Auth/provider
behavior must still be rehearsed before production.

This is a pause of the **protected database write paths**, not a freeze of browser
localStorage, every public table, external Google operations, telemetry or every
other service. Tables with `household_id` plus the named root/receipt tables are
discovered on installation; ledger migration registers its new tables afterward.
Future affected tables need the same reviewed registration. Old web tabs can still
ignore browser locks and corrupt shared local storage: close/reload them during a
future coordinated cutover. The pause does not evict or upgrade clients.

Paused statements raise SQLSTATE `08006` with detail `SM_WRITE_PAUSED`. This maps
to HTTP 503 in [PostgREST's documented error mapping](https://docs.postgrest.org/en/stable/references/errors.html#http-status-codes),
and the actual historical expense engine already treats `08*` as retryable.
The message asks the user to wait/retry; it does not claim an unjournaled action
was saved. The local PostgreSQL connection remained usable after these statement
errors. The actual HTTP mapping is documented and tested at the transport boundary
with substitutes, not certified against a newly deployed live PostgREST service.

## Activation and resume are separate operations

`activate_chore_completion_guard(reason)` is also restricted to the database owner
or service role. It takes the exclusive barrier, requires `paused=true`, and turns
enforcement on once. Activation leaves writes paused and records one audit entry;
repeating it adds no duplicate activation entry. There is deliberately no ordinary
API to disable enforcement as a rollback shortcut.

The future authorized order is: install pause capability → pause and confirm the
barrier → review backup/data → install ledger and expansion → install inactive
guard → coordinate compatible clients/old tabs → activate while still paused →
verify → separately resume and canary. Installing all source files alone does not
enable enforcement, and resuming alone does not activate it.

The operator should bound lock waits with a transaction-local timeout and check
the committed control/audit state after any interruption. A timed-out/rolled-back
pause call is not an acknowledged pause. Keep the existing rollout approval,
backup, writer inventory, canary and observation gates; local tests grant none of
those production permissions.

## Older-client rehearsal — actual historical code

`scripts/reliability/rollout-safeguard-cases.mjs` loads the real generic and expense
engines from the local Git object `ddbacfc`, transpiles that test code in memory,
and runs them against the disposable database. Journals use private file-backed
storage with acknowledged writes and atomic rename; engines are disposed and
recreated to model upgrade/restart. Original IDs, payloads and file bytes are
checked, not guessed or rewritten.

| Scenario | Verified local result |
| --- | --- |
| Expansion installed, guard absent/inactive | Old payloads and compatible versioned writes work; existing household state and all prior chore fields are preserved |
| An in-flight writer followed by pause and another writer | Pause waits; earlier transaction commits before acknowledgement; later writer is rejected without persisting its edit |
| Old repeatable-read snapshot | Its attempted protected write aborts instead of bypassing a newer pause |
| Ordinary client attempts to resume/activate, edit private controls, or forge a bypass GUC | Denied; no state change |
| Privileged direct ledger mutation while paused | Rejected too; no null-auth maintenance bypass |
| Three old queued complete/undo/complete requests during pause | Original file-backed requests remain pending with original IDs and payloads |
| Old expense create during pause | Original financial outbox retains one pending command, not a lost form or terminally discarded request |
| Install guard code | Still inactive; household data unchanged |
| Activate without pause / activate as ordinary client | Refused |
| Activate twice while administratively paused | Enabled, still paused, one activation audit record, no household data changed |
| Committed old completion with lost acknowledgement | Upgraded engine retrieves its original receipt even while paused; one reward and receipt, no hash/payload mutation |
| Uncommitted old completion after resume + enforcement | Original intent and dependent intents become reviewable conflicts, remain on disk and are not rebased or automatically retried |
| Explicit choice after reviewing canonical state | Fresh ID/current version succeeds once; old rejected payload/receipt remains retained as resolved history |
| Old financial outbox after resume | Upgraded engine creates exactly one expense/activity/receipt under its original operation ID; further retry does not duplicate it |
| Committed financial receipt replay while paused | Original result returned; no second financial activity |

This historical engine is **not proof of installed build 54 behavior**. That binary
predates the latest durable-journal work. A client without an acknowledged journal
cannot recover work it never durably recorded. Actual iPhone upgrades, native
storage and binaries still need the device sheet. Missing/unfinished journals and
work overwritten by earlier uncoordinated tabs are not reconstructed by these
tests. No user should clear storage or reinstall to resolve the cutoff.

## Verification and reproducibility

- Real PostgreSQL points/concurrency/pause/activation/historical recovery suite:
  passed, using independent connections and a freshly created disposable database.
  All prior accounting, upsert/version, receipt and account-preservation cases pass.
- Workspace typechecks: passed. **119/119** mobile test programs passed, including
  the HTTP pause case: exact pending bytes survive 503/Retry and resume with the
  original ID. The generic transport retains existing credential exclusions.
- Full **69-migration** replay and three unchanged-chore/replacement-anchor/
  stale-chart SQL regressions: checked in PostgreSQL-WASM with extension loading
  and scheduling substituted. Guard activation is explicit in that test harness.
- `git diff --check`: checked. No app export, native build, deployment, production
  SQL, environment change, external message or store action was performed.

Run from the canonical root, with the historical Git object and existing temporary
test dependencies available:

```sh
node scripts/chores/test-points-concurrency.mjs /tmp/sweetmate-points-db/node_modules
node scripts/qa-browser/check-migrations.mjs /tmp/sweetmate-event-completion-db/node_modules/@electric-sql/pglite/dist/index.js supabase/tests/unchanged_chore_updates.sql supabase/tests/replacement_chore_anchors.sql supabase/tests/stale_chart_review.sql
pnpm run typecheck
pnpm --filter @workspace/mobile run test
```

The test creates/removes only its own temporary database/journal directory. It
does not reset or migrate the existing managed QA stack. If the pinned historical
Git object is unavailable, the historical-engine rehearsal is blocked rather than
silently replaced by a current-code simulation.

## Still held

Later [actual-service local Auth/REST/Realtime acceptance](isolated-auth-realtime-2026-11-28.md)
passes on disposable services/accounts. This closes the documented local service
substitution gap for issued tokens and subscribed canonical updates; hosted
configuration/version parity, real providers and physical devices remain open.

Production backup/isolated restore review of real data shapes, actual Auth/REST/
Realtime pause and recovery acceptance, minimum-client messaging, every old-tab/
offline-writer transition, physical-device acceptance and separately authorized
deployment/build/distribution remain open. The three former implementation gaps
are now locally implemented and rehearsed; this is not a production go decision.
