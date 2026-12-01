# Household settings startup block — December 1, 2026

Owner reports build 59 reaches Households unavailable with the exact household
settings recovery message. Wi-Fi strength is not treated as the cause. Live
read-only inspection: 70 migrations, writes open, completion guard inactive;
authenticated SELECT, membership helper permission and RLS allow household
settings reads for both matching Liana accounts (one and three active households,
respectively, with matching settings rows). No settings row is missing.

Three-hour backend logs show successful membership/settings requests, alongside
24 execute_app_operation HTTP 409s and 24 PostgreSQL 23503 failures referencing
shopping_items_list_id_fkey. These aggregates alone do not identify the owner's
exact local journal entry. The error and code path reproduce the observed block:
PostgREST maps FK violations to 409; the app treats ordinary 409 as transient,
keeps retrying, and fences cold household-settings snapshots behind the unresolved
save. Existing FK constraints are protecting database integrity.

Migration 202612010002 changes only execute_app_operation. Integrity failures
return the existing status/data envelope with status 422 and original SQLSTATE.
The journal in installed build 59 already retains such rejected entries with their
original IDs/payloads while permitting cold reads to continue. Failed saves create
no success receipt. Explicit retry can reuse the ID after correcting the cause.
For a batch, any rejected child raises inside the outer transaction so earlier
child changes/receipts roll back; the returned batch result is 422. Caller grants,
RLS, receipt replay, write pause and chore CAS behavior remain intact. No list is
automatically recreated and no live item, household, cache or journal is cleared.
The mobile source additionally classifies raw integrity-code 409s as reviewable
rejections for defense in a future release; no new native build is needed for the
compatible backend fix.

Checks: workspace typecheck and 126/126 mobile test files pass. Actual isolated
PostgreSQL/Auth/PostgREST/Realtime with 71 migrations passes the SQL regression,
HTTP 200 / envelope 422 compatibility, retained-retry semantics, atomic batch
rollback, no false receipts, settings reads, pause, committed replay, canonical
points/complete/undo, membership denial and Auth refresh/sign-out. Fixtures lacked
shopping grants initially; the isolated setup was aligned to existing production
grants before the successful HTTP rehearsal. No live permission was broadened.

Fresh read-only backup captured 22:05:24–22:06:08 UTC in private directory
/Users/lianawarnakulasooriya/Downloads/SweetMate-release-backups/2026-12-01-170521-rollout.
Archive 2,373,207 bytes, SHA-256
99d0698aadacea6c7a79d3f5bee2940614b74bdc0f5fd539860c293aed8d651d.
Isolated restore verified all 99 tables, 116 foreign keys and five sequences.
Migration rehearsal preserved all 51 pre-existing public tables. Archive does not
include Storage object bytes or a separately recoverable managed-service
configuration/credential set. Earlier backups are retained.

Applied only the reviewed function migration in an invariant-checked transaction
at 22:08:40–22:08:41 UTC. All 49 compared public tables (excluding only operational
pause control/audit) retained identical data; no synthetic production mutation
was sent. Migration count is 71, writes are open and the completion guard remains
inactive. Postflight confirmed authenticated-only execution and SECURITY INVOKER.
The original function definition, archive checksum and rollout/postflight evidence
are retained privately with the backup. Temporary database credential scripts
were removed. The owner was asked to tap Try again in build 59; phone outcome is
pending. Public release, App Store Connect, native builds, PostHog deletion and
real test fixtures remain untouched.
