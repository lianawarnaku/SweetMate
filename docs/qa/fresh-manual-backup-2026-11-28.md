# Fresh live database backup and isolated restore

Captured November 28, 2026, **5:05:16–5:05:55 p.m. America/New_York**.
Restore verification completed at **5:07:31 p.m. Eastern**.

Existing Keychain Supabase CLI authentication was used for the existing linked
SweetMate project `eqnogaftebuqfwwelbdx`. No password reset, new account or access
grant was needed. Live database access was restricted to `pg_dump` reads with
`default_transaction_read_only=on`, a five-second lock timeout and a two-minute
statement timeout. No pause, migration, application write, build or deployment
occurred. Live activity was not stopped; subsequent commits are outside the dump.

## Private artifacts

Directory: `/Users/lianawarnakulasooriya/Downloads/SweetMate-release-backups/2026-11-28-170436-fresh`
(0700; all files 0600). Raw database files and private logs are outside the repo.
The prior November 27 backup remains unchanged.

- `database.dump`: PostgreSQL 17.6 custom archive, **2,064,573 bytes**, from one
  consistent pg_dump snapshot, including schema and data.
- `database.sql` and `archive-list.txt`: offline derivatives of that archive.
- `capture-manifest.json`, `restore-verification.json`, `SHA256SUMS`, private logs,
  `README.txt` and `verify-isolated-restore.py`: capture/recovery evidence.
- Temporary credential-bearing CLI dry-run script was removed after use; no
  credential value was printed, copied into repository files or included here.

Archive SHA-256:

```text
0f2b1bfb6d08518a2f86be843c9c74c486aa03a679d4bc10caaa8d095b746e8b
```

Checksums detect later changes; they do not establish encryption or an off-device
copy. Neither protection was independently verified or configured in this task.

## Restore and data verification

A new PostgreSQL 17.6 container used the locally installed Supabase database image.
It had no network, no published ports, a read-only root filesystem and temporary
database storage. The existing QA database was not modified, and no image was
downloaded. Only its image identity was read.

Pre-data, data and post-data archive sections restored with stop-on-error enabled.
No platform schema was borrowed from QA: the fresh archive supplied its schemas.
The image supplied compatible extension implementations. Six event triggers were
excluded from this rehearsal, and cron launching was explicitly disabled. Original
definitions remain in the raw archive. Role names were created as local stubs;
managed role passwords/attributes were not recreated. Data-loading application
triggers were suppressed. The network boundary prevented external service effects.

| Check | Result |
| --- | --- |
| Table data | **92/92 matched**: 90 identical COPY outputs; two matched through typed JSONB multiset comparisons including duplicate multiplicity |
| Foreign keys | **108** checked; zero orphaned non-null references |
| Saved sequence values | **4/4** matched values and `is_called` state |
| Migration history | **65**, latest `202611270003` |
| Aggregate snapshot checkpoint | 16 households, 20 active memberships, 20 Auth users |
| Storage metadata | 0 object rows |
| Scheduler / Vault database records | 4 cron jobs, 6 encrypted Vault rows restored; no job execution or decryption test |
| Raw archive integrity | SHA-256 unchanged through verification |
| Cleanup | Only the new container and temporary database removed; no matching restore container remains |

The four prepared November 28 safeguards remain undeployed and are not part of
this live snapshot. This task does not pass device/managed API acceptance or
authorize a cutover.

## Coverage and limits

This is materially broader than the prior manual dump: it captures application,
Auth, Storage metadata, migration history, cron, Realtime database records, Vault
encrypted rows and other non-system database objects emitted by pg_dump.

It is not a full hosted-service backup. Physical Storage object bytes, managed
Auth/project/provider settings, global role credentials/attributes, server/Vault
decryption keys, Edge Function deployments and secrets, external Google/vendor
data, browser/device journals and post-snapshot activity are not proven covered.
No physical Storage objects were listed in this snapshot, but no separate object
store export was performed. Restored Auth/token rows do not demonstrate working
sign-in or refresh; encrypted Vault rows do not prove portable decryption.
Platform event triggers, cron execution and managed services were intentionally
not exercised. Those remain full-service recovery acceptance work.

Use the private README/script for another isolated verification. Never run the
derived restore SQL against the live project as a routine rollback; reconcile
legitimate later writes before any separately authorized recovery decision.

Related: [historical backup check](manual-backup-restore-2026-11-28.md),
[read-only live preflight](read-only-rollout-preflight-2026-11-28.md),
[coordinated rollout](../release/coordinated-reliability-rollout-2026-11-28.md).
