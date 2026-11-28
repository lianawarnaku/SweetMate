# Completion conflicts and same-origin tab journals

November 28, 2026. Canonical `main`, baseline `ddbacfc`, preserving the existing
uncommitted points/privacy/QA work. **Implemented locally; not deployed.**
No production records or existing browser-persona data were changed. No native
build, Expo app export, OTA, upload, distribution or release was started. The
pending PostHog deletion was left alone.

## Completion conflict contract

Migration `202611280002_chore_completion_versions.sql` adds
`chores.completion_revision`, initially zero without changing any completion or
score. It follows the locally prepared transactional points migration. The later
[safeguards implementation](local-rollout-safeguards-2026-11-28.md) separates guard
installation into `003`, inactive by default, with activation restricted to an
administrator while the new `000` write barrier is paused. Earlier test counts
below describe the previous iteration; the latest full replay contains 69 files.

The app increments an occurrence's version on each explicit complete/undo intent
and carries it through row mapping, journaling and retries. Server row locking
serializes competing updates. A changed completion needs the canonical version
plus one; an already-matching state/version is a no-op. An older or skipped
version raises `PT409` with detail `SM_CHORE_CONFLICT`, rolling back the whole
chore/points/receipt batch. A delayed old completion cannot resurrect an undone
cycle, and an old undo cannot reverse a newer cycle. Replays that already have a
durable server receipt return that receipt without mutating again.
Existing-row upserts defer the INSERT-phase check to the locked UPDATE phase;
the app's actual `INSERT ... ON CONFLICT DO UPDATE` path is covered, not just
direct SQL UPDATE statements.

The policy header `completion-cas-v1` is a compatibility signal, not an authority
grant: RLS, membership and the prior server accounting/undo checks still apply.
Maintenance and account-finalization branches retain their existing boundaries.
Historical rollback-blob bootstrap is handled separately from new completions.
Chart RPC composite-row inserts normalize their omitted version column to zero.
New recurring occurrences start at zero and retain the completed occurrence's
version/history. Realtime completion versions take precedence over device clocks.

## Conflict recovery

The generic journal treats only this specific version error as a terminal
completion conflict. It retains the rejected request and server response, marks
later queued commands involving the same chore for review, and continues unrelated
work. Neither startup nor explicit Retry sends these stale intents again. The
transport exposes a chore conflict message and requests canonical household/chore
reload; cold-read blocking excludes rejected records so that refresh can proceed.
The user must review canonical state and choose a new action. Versions are never
silently rebased to make an old intent overwrite another device's work.

An explicit replacement for the same request resource hides superseded rejection
records from pending notices but retains them as resolved local records. This
prevents another tab awaiting the old ID from resending an error that had no server
success receipt. Larger failed batches may remain visible until their affected
resources are reviewed/replaced; Retry is a refresh, not an automatic conflict
resolution or discard. Account deletion's existing scoped storage cleanup covers
these records. No blanket journal reset or deletion was introduced.

## Shared-tab coordination

On web, the singleton transport uses real Web Locks scoped to the existing account
journal key. Every read/modify/write re-reads storage while holding its storage
lock. Draining uses a distinct network lock, allowing another action to be durably
appended while a send stalls. A tab whose operation was drained by a peer retrieves
the stable receipt using the original operation ID and action-time copied request.
Storage events refresh peer pending status and trigger reload when peer work
finishes. Listeners are removed on disposal/account switch. No tokens or request
authorization headers are stored.

The separate expense outbox also uses Web Locks and re-reads its account/household
journal before each serialized operation. It preserves its existing full
save/send sequence inside that lock, existing server financial receipt/version
protocol and request timeout. Another tab may wait for that bounded send before
its expense reaches storage; durability starts only when storage acknowledges it.
The general journal's separate append/network locks provide earlier staging for
its supported actions. Neither path promises to preserve an unfinished write or
an unsubmitted form.

Unsupported browsers fail closed rather than silently use an unsafe local mutex.
Native paths retain the existing singleton/single-runtime queue. Coordination is
same-origin/same-browser-profile: different profiles, devices or origins have
separate storage; server version/receipt checks handle their requests.

## Verification

- Workspace typechecks passed; **119/119** mobile test programs passed.
- Real disposable PostgreSQL sessions passed stale completion after undo, stale
  undo after a newer completion, duplicate desired state, first-author retention,
  revision skipping/legacy-header rejection, and journaled complete → undo →
  complete using the actual receipt-wrapped upsert path with one active reward.
  The actual AppContext callback also stages versions 1, 2 and 3 for rapid taps.
  A concurrent stale completion waited on an
  in-flight undo's row lock, then failed without re-awarding points. All earlier
  transactional-points preservation/replay/account-finalization cases still pass.
- **67** ordered migrations replayed in PostgreSQL-WASM; unchanged-chore,
  replacement-anchor and stale-chart SQL suites passed. Extension loading and
  scheduling are substituted, so this is not a live Supabase/cron certification.
  Fixture updates supply the new explicit version/policy contract without
  weakening the production guards.
- Real Web Locks in Node passed two independent journal engines, stalled-network
  appends, exact peer receipts, restart, and two expense engines preserving both
  offline commands then recovering exactly once. Tests also cover conflict chains,
  retained rejection receipts, action-time request copying, malformed storage,
  unsupported-browser refusal and account-scoped storage notifications.
- The actual durable transport test confirms HTTP conflict classification, visible
  feedback, canonical reload notification and no stale Retry replay. HTTP error
  mapping is substituted there; the database SQLSTATE is tested against PostgreSQL.
- Actual Chrome same-origin fixture tabs showed shared pending entries
  `["one","two"]`, peer draining with exactly two receipts, and the first tab
  retrieving `Receipt one`. A browser worker's termination released its lock; a
  second tab waiting for a held lock acquired it when the first tab closed. Storage
  events updated the peer's pending count. These browser-only tests use the actual
  journal with disposable storage and modeled receipts, not production Auth/REST.
  Node's worker-termination lock test did not release its lock, so that result is
  not used as proof of browser termination; Chrome was checked directly instead.
- The loopback fixture server was stopped. Its disposable local-origin test data
  contains only the labels `one`/`two` and synthetic receipts. Existing service tabs,
  profiles and QA households were preserved. `git diff --check` passed.

Reproduce the main checks:

```sh
pnpm run typecheck
pnpm --filter @workspace/mobile run test
node scripts/chores/test-points-concurrency.mjs /tmp/sweetmate-points-db/node_modules
node scripts/qa-browser/check-migrations.mjs /tmp/sweetmate-event-completion-db/node_modules/@electric-sql/pglite/dist/index.js supabase/tests/unchanged_chore_updates.sql supabase/tests/replacement_chore_anchors.sql supabase/tests/stale_chart_review.sql
```

The browser-only fixture is `scripts/reliability/shared-tab-browser-fixture.mjs`.
It serves only loopback test HTML/journal modules, transpiled in memory; it neither
builds Expo nor loads credentials or real households. Use a fresh `qa-...` run
parameter for another rehearsal. It is not a supported app preview.

## Deployment remains held

The [coordinated rollout plan](../release/coordinated-reliability-rollout-2026-11-28.md)
and [targeted acceptance sheet](../release/reliability-phone-acceptance-2026-11-28.md)
now define the staged gates, exact device scenarios and recovery limits. They do
not execute the rollout. Schema expansion, inactive guard installation, explicit
activation under pause and historical-journal recovery are now implemented and
rehearsed locally. Actual managed-service/device acceptance and writer coordination
remain required; see the current safeguards report for scope and evidence.

Do not apply either pending migration to production or the managed QA backend
without a separate deployment instruction, backup and isolated-restore review.
The new version column must be present before a compatible client writes it.
Conversely, activating this guard deliberately rejects old clients' unversioned
completion changes; **do not activate it ahead of a coordinated, authorized
client rollout**. Installing its inactive code is a separate stage.
Do not weaken the guard merely to keep an old client's completion writes working.

All same-origin tabs must be upgraded/reloaded together: an old uncoordinated
writer can ignore Web Locks and still replace the old-format journal. The new code
preserves the existing storage key/records; it cannot recover work overwritten
before it was present. Close old-version tabs before rollout, preserve unsent
records and confirm recovery with disposable records first. Never clear real
local storage or change projects to force a cutover.

Full app/native acceptance remains open: real Auth/PostgREST/Realtime delivery of
conflicts and refresh, actual browser freeze/crash/unload timing, offline iPhone
force-quit/reopen and preserved sign-in. The checks above establish local source,
SQL and browser-mechanism behavior, not a shipped phone fix.
