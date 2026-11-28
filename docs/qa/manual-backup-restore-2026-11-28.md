# Existing manual backup: age, coverage and isolated restore

Checked November 28, 2026, about 5 p.m. America/New_York. No live requests,
production writes, builds, exports or deployments were made for this check.
Original backup files and existing QA databases were preserved.

## Located backup and age

Private directory: `/Users/lianawarnakulasooriya/Downloads/SweetMate-release-backups/2026-11-27-security`.
Directory permissions are 0700; the five existing files are 0600.

| File | Last modification, Eastern | Size |
| --- | --- | --- |
| `schema.sql` | Nov 27, 9:58:20 p.m. | 263,881 bytes |
| `data.sql` | Nov 27, 9:58:50 p.m. | 1,741,568 bytes |
| `auth-schema.sql` | Nov 27, 10:13:42 p.m. | 54,014 bytes |
| `restore-verification.json` | Nov 27, 10:15:36 p.m. | 104 bytes |

The data dump is approximately **19 hours old** at this check. These are filesystem
timestamps, not independently signed snapshot times. The data header identifies
PostgreSQL/pg_dump 17.6 and includes the completion marker. Separately collected
schema files do not prove a single coordinated snapshot across all components.

Restored history contains **59 migrations through `202611260003`**. The dashboard
preflight found 65 through `202611270003`, so this backup predates six deployed
migrations: current chart review, owner-leave guard, own-membership revocation,
durable app operations, invitation controls and Google credential grants. It also
cannot contain legitimate activity after its capture. Do not restore it over live
data as a routine rollback. The initial verbal estimate of four missing migrations
was superseded by the restored migration inventory.

## Coverage and gaps

Included: 68 table-data sections across `public`, `auth` and `supabase_migrations`;
application schema/functions/policies/grants; Auth/migration schema; sequence
set-values. Application data includes chores, scores in household snapshots,
expenses/payments/receipts, shopping, borrowing, schedules and preferences. Auth
records include users, identities, sessions, MFA and token tables. The dump also
contains the application's Google connection table; treat it as sensitive.

Not established by this backup: Storage object bytes or Storage metadata data,
Vault secret values, managed role credentials/attributes, project Auth/provider
settings, OAuth client secrets, Edge Function deployment and secrets, cron jobs,
Realtime/service configuration, external Google data, analytics history or DNS.
Restoring Auth tables does not demonstrate working sign-in, refresh or recovery.
Local permissions do not prove encryption at rest, an off-device copy, retention
or a maintained backup schedule. No such protections were changed.

## Isolated restoration

A fresh PostgreSQL 17.6 container used the already installed Supabase database
image, with **network disabled**, no published ports, a read-only root filesystem
and temporary database storage. No image download or app build occurred.

Platform-only `storage`, `extensions` and `vault` schema definitions were read
from the existing local QA database; that database was not changed. Missing role
names were stubbed locally, `pg_net`/`pg_stat_statements` preload was configured
only in the disposable instance, and the `pg_cron` extension statement was omitted.
Auth triggers targeting public functions were deferred until those functions
existed. Data restore used replication-role `replica` to prevent application
triggers from performing effects. Network isolation prevented restored credentials
or functions from reaching external services.

This dependency on supplied platform schemas means the backup is **not proven
self-contained**. Initial rehearsal failures were local setup issues (socket,
duplicate schema and extension preload); failed instances were removed without
changing source backup files. SQL errors were retained only in private temporary
diagnostics. No credentials or row contents were printed.

Validation:

- All five restore stages completed with stop-on-error enabled.
- All 68 table-data sections matched: 66 had identical COPY output; chores and
  recurring occurrence keys passed typed JSONB multiset comparisons, including
  duplicate-row multiplicity, despite COPY order/representation differences.
- All 98 public/Auth foreign keys had zero orphaned non-null references.
- The one sequence counter explicitly recorded by the data dump matched its
  saved value and `is_called` state; this does not assert unrecorded sequence state.
- Restored aggregate checkpoint: 16 households, 20 active memberships, 20 Auth
  users. These are historical backup counts, not a fresh live census.
- Original files were fingerprinted before/after and remained unchanged.
- Only the newly created container and its temporary database were removed.

Private detailed evidence: `/tmp/sweetmate-backup-verification-98d241e88c/verification.json`
(0600, inside a 0700 directory). The local rehearsal script is
`/tmp/sweetmate-verify-manual-backup.py`. Temporary files are not durable or
off-device backup evidence.

This proves restoration and the stated data-integrity checks under an adapted
local platform. It does not certify production recovery, managed Auth behavior,
service configuration, credentials or current live-data preservation across a
future cutover. A fresh, covered backup and separately approved recovery rehearsal
remain necessary before rollout.

Source SHA-256 fingerprints:

```text
schema.sql      9e75ccb616676309137ac6712102ce7bb5c378abb361c177ad5591eaa994ac49
data.sql        2ed9ba376e6b9321f2069869bcc55df6673daa7a4403c43cf6406f68a3f73334
auth-schema.sql 567e83edc37e41b34a631d41403465e0272d5c81956aba15bf17ebf542936930
```

Related: [read-only live preflight](read-only-rollout-preflight-2026-11-28.md),
[coordinated rollout](../release/coordinated-reliability-rollout-2026-11-28.md).
