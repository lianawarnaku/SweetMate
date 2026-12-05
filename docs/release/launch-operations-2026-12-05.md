# SweetMate launch operations and recovery

Prepared December 5, 2026. Operational preparation, not a scheduled automation,
paid monitoring deployment, completed disaster-recovery exercise or launch approval.
Owner: Liana Warnakulasooriya. Support: support@sweetmate.info, monitored per the
owner's prior confirmation. The implementing agent can assist in an active chat;
it is not an unattended on-call service.

## Launch observation

During controlled canary and the first release session, check immediately after
cutover, after the first quarter-hour scheduler run and before broadening access:

| Signal | Expected | Stop condition / action |
| --- | --- | --- |
| Public home/privacy/support/deletion and auth-confirm | Intended content, valid TLS, security headers; nonexistent page is 404 | Repair/roll back the website deployment if content or callback assets fail |
| Auth/REST/Realtime | Normal sign-in, authorized reads and convergence; outsiders denied | Hold expansion on cross-household exposure, sign-in failure or unexplained convergence errors |
| Durable saves | Stored operation acknowledged once or retained for actionable review | Preserve journals; do not clear storage or automatically retry altered payloads |
| Scores and financial records | Reconcile canonical records, receipts and activity | Any unexplained change stops expansion; use reviewed write pause if containment is needed |
| Reminder cron/worker | Active quarter-hour job; recent runs succeeded; unauthenticated invocation denied | Investigate failed runs/provider receipts; never equate scheduler success with actual phone delivery |
| Native notifications | Consenting fixture observes display and correct authorized item opening | Hold notification sign-off on wrong-account routing or opt-out failures |
| Support/privacy queue | New requests acknowledged and assigned; exact erasure scope recorded | Preserve evidence; use the vendor runbook; never mark a queued request physically erased |

The observation duration/cohort needs owner agreement after phone testing. No
background monitor or outgoing test notification was enabled by preparing this.

## Recovery inventory and coverage

| Component | Available evidence / recovery route | Remaining limitation |
| --- | --- | --- |
| Database/Auth application rows | Private December 4 all-schema archive; 110-table isolated restore, 131 foreign keys; checksum reverified December 5 | Not a current point-in-time copy; reconcile all subsequent legitimate writes before any restore |
| Storage | Live read-only December 5 object count is zero | Database archives do not contain object bytes; if uploads begin, include separately protected object backups |
| Migrations/functions | Canonical main and Git remote; 80 deployed migration records | Do not blanket-push historical migrations or assume dropping tables is a rollback |
| Vault and secrets | Existing approved CLI access works; database archive may contain encrypted Vault data | Encrypted rows alone do not prove recovery of the original encryption key or hosted project settings |
| Auth configuration/Google/Apple/APNs | Existing production service and signing setup preserved | Owner account recovery, OAuth secret expiry and full hosted-setting reconstruction still require private verification |
| Cron | Named outstanding-reminders job active; last four runs succeeded December 5 | Rebuild jobs disabled first during restoration; do not replay due notifications blindly |
| Website | Current Cloudflare static deployment and prior production rollback retained | Cloudflare account recovery/DNS/export custody not certified by HTTP success |
| App binary | Signed build 63, exact IPA checksum and source recorded; provisioning valid until July 24, 2027 | Source tooling patches after its commit are not in this binary; native behavior still requires acceptance |
| Backup custody | Private archives remain outside Git/builds under Downloads/SweetMate-release-backups | Independently recoverable encrypted/off-device copy and owner recovery-code custody not verified |

## Incident procedure

1. Hold cohort expansion and store release. Record build/source/time, affected
   operation IDs privately, error category and the last confirmed canonical state.
2. Preserve pending/rejected journals, receipts and original backup. Do not log
   tokens, passwords or unrelated household content in a public report.
3. For write-integrity incidents use the reviewed administrator-only write pause
   under the [coordinated rollout plan](coordinated-reliability-rollout-2026-11-28.md).
   Keep reads available; do not disable RLS or revoke real accounts as containment.
4. Reproduce on isolated disposable resources. Prefer a compatible forward fix.
   Activated completion enforcement is not routinely reversible; do not deploy an
   incompatible old client or disable its guard to hide failures.
5. Restore a backup only after a separate consequential-recovery decision and
   reconciliation of post-backup writes. First restore in an isolated network with
   cron, external delivery and event triggers controlled; prove data comparisons.
6. Resume with a small agreed cohort; check invariants and phone results before
   expanding. Record what was restored, preserved, unresolved and observed.

Keep access credentials and MFA recovery material in the owner's existing secure
storage. Do not create a new credential, purchase recovery services or upload
private archives merely to tick this checklist.

## Provider retention review

Fresh official-document review distinguishes published service defaults from
account-specific guarantees. The current public policy already describes provider
processing without promising an invented universal purge time.

| Provider/data | Published or observed behavior | Open evidence |
| --- | --- | --- |
| PostHog | Live project default/plan maximum 12 months; no custom period. Person deletion is separate from event retention. Exact synthetic audit still returns its two original events | Vendor queue status, complete event/alias purge and backup restoration safeguards; native opt-out/queue test |
| Supabase | Free-plan API/database logs normally retained one day; automatic daily backups are a paid-plan feature. Core database persists with active project | Exact internal security/telemetry deletion and account-specific retention need provider confirmation; manual backup custody remains owner-controlled |
| Expo | Build logs/artifacts up to 90 days; backups deleted within 90 days. Push payload stays in memory/queues only until delivery handoff; push tokens are stored | No fixed token purge or all-log expiry is inferred; native token retirement still needs acceptance |
| Cloudflare | Public policy uses purpose/legal retention criteria. Pages Functions metrics offer up to three months of history | SweetMate is a static export, not a claim to use Functions metrics; no universal edge/security log purge period is established |

Sources checked December 5:
[Supabase logs](https://supabase.com/docs/guides/observability/logs),
[Supabase backups](https://supabase.com/docs/guides/platform/backups),
[Supabase retention framework](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq),
[Expo security](https://expo.dev/security),
[Expo push FAQ](https://docs.expo.dev/push-notifications/faq/),
[Cloudflare privacy](https://www.cloudflare.com/privacypolicy/),
[Pages metrics](https://developers.cloudflare.com/pages/functions/metrics/),
[PostHog storage/deletion](https://posthog.com/docs/privacy/data-storage#data-deletion).

Sentry remains inactive in the latest production audit; future Sentry activation
gates are not unfinished setup for this launch. No additional observability
service, paid authentication domain or new processor was enabled.
