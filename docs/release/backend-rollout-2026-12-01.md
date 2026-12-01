# Authorized compatible backend rollout — December 1, 2026

The owner explicitly authorized the data-preserving backend rollout and
replacement TestFlight build after the missing completion column blocked build
56. Public App Store release remains excluded.

## Backup and rehearsal

Fresh all-schema read-only custom archive captured 10:12:03–10:12:45 a.m. Eastern:
`/Users/lianawarnakulasooriya/Downloads/SweetMate-release-backups/2026-12-01-101200-rollout`.
Archive SHA256: `17d78d940f5fb5c755b478b1a5ecd6960250371142de83b9d40cb7b8bcb742c4`.
Private directory/files are 0700/0600. No archive, user records or credentials
are committed to GitHub. Coverage/limitations match the
[previous full backup rehearsal](../qa/fresh-manual-backup-2026-11-28.md).

A new network-none/no-host-port PostgreSQL container restored all 92 table
sections: 90 exact COPY matches and two typed JSONB multiset matches. All 108
foreign keys had no orphans; four sequences matched. Restored 65 migrations,
16 households, 20 active memberships, 20 Auth users, zero Storage object rows,
four cron jobs and six encrypted Vault rows. Cron execution was disabled, event
triggers excluded from rehearsal, managed roles stubbed. Then all four exact
prepared migrations applied successfully to this restored live data; existing
public records were unchanged. Only this new container was removed.

## Production execution

Target: existing `eqnogaftebuqfwwelbdx`, source `443def1` (migration source
introduced in `4409fe6`). Existing migration history matched the expected 65
through `202611270003`; the four new versions and corresponding objects were
absent before execution.

Applied only the four reviewed migrations in one transaction, with five-second
lock timeout and 120-second statement timeout; recorded exact file contents in
migration history. The migrations installed pause controls, seeded transactional
point accounting, expanded completion versions, and installed the inactive guard.
The pause barrier was asserted at 10:14:22 a.m. and cleared at 10:14:27 a.m.
Eastern inside the transaction; affected table locks bounded concurrent writes.
There was no prolonged maintenance window or separately committed paused state.

Before commit, typed JSON fingerprints for all 44 preexisting public tables
matched (excluding only the new default-zero completion_revision field). Existing
scores matched seeded opening balances. Result: 20 balances and 183 historical
opening awards; no reconstructed points or replayed historic bonuses. Existing
household, membership, chore, expense and unrelated data were preserved.

Migration count is now 69, ending `202611280003`. Writes are open.
**Completion guard remains inactive:** no old-client cutoff was performed.
The schema prerequisite for the new app is resolved. Full conflicting-intent
protection is not certified active until the coordinated acceptance/activation
stage. Do not silently activate it while older clients/queues remain uninventoried.

## Postflight and remaining acceptance

Read-only live postflight checks cover committed migration state, new column,
private table permissions and administrator-only pause/activation functions.
Public REST schema-cache check uses select=completion_revision with limit=0;
no household rows are returned. Device/native OAuth and Google verification
remain unpassed. Phone/build inventory and old browser/tab transition are still
needed before guard activation. See [phone handoff](../qa/read-only-follow-up-2026-11-29.md)
and [coordinated plan](coordinated-reliability-rollout-2026-11-28.md).

No production synthetic household was created, no real user was signed out or
removed, no journal was cleared, and no public release was submitted. This report
supersedes historical HOLD statements only for the explicitly executed stages.

Additional restored-snapshot identity review: zero invalid roommate-array shapes,
zero duplicate roommate IDs, zero unknown roommate identities, and zero snapshots
without a household. A repeat isolated restore/migration rehearsal passed with
these checks; no existing QA or live data was changed by that verification.
Live postflight confirmed the committed 69 migrations, default-zero completion
column and writes-open/guard-inactive state. Authenticated clients have neither
private-table SELECT nor pause/activation EXECUTE. REST limit=0 new-column read
returned HTTP 200 and no rows. Signed-IPA inspection also confirmed the actual
packaged icon is the white house on black.
