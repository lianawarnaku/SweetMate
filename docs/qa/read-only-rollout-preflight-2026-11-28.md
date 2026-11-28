# Read-only rollout preflight

November 28, 2026, America/New_York. Canonical checkout on `main`; existing
uncommitted work preserved. No build, export, deployment, production data writes, sign-in,
queue replay, phone-app launch or existing-data edit was performed. This report
does not authorize rollout or pass physical-device acceptance.

## Local review and repeat verification

- Reviewed the four prepared migration stages: pause capability, points ledger,
  completion-column expansion, and inactive guard installation. Installation
  defaults remain writes open and enforcement inactive. Explicit activation
  requires an administrative pause and does not resume writes.
- Reviewed pause grants and registration: ordinary clients cannot control the
  pause/activation or read the private audit. The barrier covers public tables
  with `household_id` and the named household/receipt/account-finalization roots;
  the ledger registers its new tables. This is not a global freeze of Auth,
  external services or local storage. Future tables need reviewed registration.
- Reviewed completion-version serialization and browser journal coordination.
  Browser locks fail closed when unavailable. Existing journals are not reset.
- Item-name analytics remains opt-in behind its explicit environment switch;
  the local mobile environment does not set that switch. This does not establish
  the configuration of any already installed binary.
- Repeated real PostgreSQL points/concurrency/pause/activation/historical-journal
  recovery tests: PASS. Only the test's newly created loopback database and
  disposable journals were changed and removed. Historical code is `ddbacfc`,
  not certification of installed build 54.
- Repeated 69-migration replay and three SQL regressions: PASS, using disposable
  PostgreSQL-WASM with extension/scheduling substitutions.
- Workspace typechecks: PASS. Mobile tests: 119/119 PASS. `git diff --check`: PASS.

Local logs: `/tmp/sweetmate-safe-checks-points.log`,
`/tmp/sweetmate-safe-checks-migrations.log`, `/tmp/sweetmate-safe-checks-types.log`,
and `/tmp/sweetmate-safe-checks-mobile.log`. These temporary files are not durable
release artifacts.

## Initial public-key live API observations

Target matched the established production project `eqnogaftebuqfwwelbdx`.
Only public-key GET requests were issued; table reads used `limit=0`, returned
no user records, and did not invoke RPCs. Python's initial HTTPS requests failed
before receiving HTTP responses; Node's verified HTTPS transport succeeded.
No certificate verification was disabled. Keys were not printed or saved here.

| GET | Observed result | Scope of evidence |
| --- | --- | --- |
| `/auth/v1/health` | 200, GoTrue v2.199.0 | Auth endpoint reachable; not a sign-in/refresh test |
| `/rest/v1/chores?select=id&limit=0` | 200, zero rows | REST endpoint accepts empty anonymous read; does not prove member access/RLS |
| `/rest/v1/chores?select=completion_revision&limit=0` | 400 / `42703`: column does not exist | API currently reports no prepared completion-version column |
| `/rest/v1/app_write_control?select=singleton&limit=0` | 404 / `PGRST205`: table absent from schema cache | Control table is unavailable through this API; not privileged proof of database absence |
| `/rest/v1/` | 401: Secret API key required | Public credentials cannot inspect OpenAPI metadata on this target |

These observations are consistent with the safeguards remaining local. They are
not a substitute for privileged migration-history/schema inspection and do not
establish current backend pause/guard state. No database/management credential was
available in the process environment or usual local token files, and no Supabase
connector was available. No account credentials were requested or refreshed.

## Signed-in dashboard follow-up

The existing Chrome Supabase session was signed in to SweetMate, project
`eqnogaftebuqfwwelbdx`, main / PRODUCTION. No credential entry, credential export,
new token or access grant was needed. Browser-tab automation timed out; Chrome's
native accessibility controls successfully displayed the existing dashboard.

Catalog queries ran through the dashboard SQL editor as `postgres`, each inside
`BEGIN TRANSACTION READ ONLY` / `COMMIT` with a 10-second statement timeout. They
read migration metadata, definitions, grants and policies only, not household
records or credentials. The editor created an incidental private query snippet;
no existing snippet was overwritten or deleted. No application RPC was invoked.

### Migrations and installed schema

- 65 migration entries, latest `202611270003 google_credential_grants`.
- Recent predecessors include `202611270002 household_invitation_controls` and
  `202611270001 durable_app_operations`.
- Zero migration entries at or after `202611280000`.
- Catalog confirms absent `app_write_control`, `app_write_control_audit`,
  `chore_point_balances`, `chore_point_awards`, `chore_point_opening_completions`,
  and the `chores.completion_revision` column.
- Prepared pause/activation/installer/completion-guard functions are absent.
  No `aa_app_write_pause` or `zy_guard_chore_completion_version` trigger was found.
- Existing chore triggers cover policy admission, deleted-member sanitation,
  recurrence/obligation enforcement and unchanged-update suppression.

The four new migrations are therefore still local preparation, not live fixes.
This is an installed-object/history inventory, not a byte-for-byte audit of every
historical migration statement or every database function.

### Relevant live permissions

| Object | Observed definition/grants |
| --- | --- |
| `chores` | RLS enabled; authenticated SELECT/INSERT/UPDATE/DELETE policies require `is_household_member(household_id)` |
| `household_states` | RLS enabled; authenticated SELECT/INSERT/UPDATE policies require membership; writes also require `auth.uid() = updated_by`; no DELETE policy in inspected results |
| `is_household_member(uuid)` | Stable security-definer helper, fixed `search_path=public`; checks current Auth user and `status = 'active'` |
| `app_operation_receipts` | RLS enabled, own-user policy (`user_id = auth.uid()`) for authenticated callers; authenticated SELECT/INSERT only, no UPDATE/DELETE grants; no anonymous CRUD grants |
| `account_deletion_transactions` | RLS enabled; no anonymous/authenticated CRUD grants or policies in inspected results |
| `execute_app_operation` | Security invoker, fixed `search_path=pg_catalog, public`; authenticated/service EXECUTE, anonymous denied |
| `finalize_account_deletion` | Security definer, fixed `search_path=pg_catalog, public, auth`; service EXECUTE, authenticated/anonymous denied |

`chores` and `household_states` have broad base CRUD grants for anonymous and
authenticated roles, with row access constrained by RLS and the policies above.
A base grant alone is not anonymous row access. No permissions were changed.
No actual member/outsider mutation or role-impersonation test was performed.
New safeguard grants cannot be inspected live because those objects do not exist.
This targeted review is not an exhaustive audit of unrelated tables/integrations.

### Backup status

The [scheduled backup page](https://supabase.com/dashboard/project/eqnogaftebuqfwwelbdx/database/backups/scheduled)
states **Free Plan does not include project backups** and shows an upgrade offer,
not an available scheduled-backup inventory. The
[point-in-time page](https://supabase.com/dashboard/project/eqnogaftebuqfwwelbdx/database/backups/pitr)
also shows the Pro add-on upgrade requirement; PITR is not currently available.
No upgrade, backup, restore or configuration change was started.

This does not establish whether private manual dumps exist or their freshness,
retention, protection and coverage. Earlier handoff evidence describes a prior
private dump/isolated restore; that is not a fresh pre-cutover backup or proof of
full-service recovery. Auth, Storage objects, functions/secrets and external
services still need explicit coverage review. Fresh backup/isolated restore
acceptance remains a rollout prerequisite.

## Unverified and intentionally untouched

Latest authorized follow-up: [fresh live database backup and isolated restore](fresh-manual-backup-2026-11-28.md)
captured the current 65-migration database in one read-only snapshot and verified
92 table-data sections locally. Full hosted-service recovery and post-snapshot
reconciliation remain separate gates.

Subsequent local-only follow-up: [existing manual backup and isolated restore](manual-backup-restore-2026-11-28.md)
verified the historical dump's age, coverage and adapted local data restore. It
does not pass fresh pre-cutover backup or full managed-service recovery gates.

- Full historical definition comparison and unrelated integration permissions:
  outside this targeted read-only review. Private safeguard controls/audit are
  absent, not merely inaccessible.
- Fresh pre-cutover backup, full-service recovery and live before/after invariants:
  not performed. Historical local table restore is covered by the follow-up above.
- Managed Auth/PostgREST/Realtime pause, permission, conflict, receipt and recovery
  behavior: requires approved isolated writes; not passed by these GET requests.
- Device model/OS/build, signed-in identity and pending journal inventory: no
  device connected/inspected; all remain pending. Do not launch an app to collect
  them if that could drain its queue. Record version/OS via device Settings.
- Physical upgrade/offline/termination/concurrent intent/haptics and real-app
  shared-tab cases: remain NOT RUN in the device acceptance sheet.
- PostHog deletion and real analytics history: untouched.

Continue with the [device acceptance sheet](../release/reliability-phone-acceptance-2026-11-28.md)
and [coordinated rollout plan](../release/coordinated-reliability-rollout-2026-11-28.md).
