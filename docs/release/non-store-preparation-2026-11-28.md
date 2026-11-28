# Non-store preparation and name-analytics decision

Latest checklist follow-up: intended reliability changes are now committed as
`4409fe6`, and next-candidate name availability/consent policy as `efcf54a` on
canonical `main`. Neither commit was pushed or deployed. See the
[A–V execution status](checklist-status-2026-11-28.md) for what passed and what
still requires devices, provider review or later rollout/build authorization.
Earlier “uncommitted” descriptions below are historical for those selected files;
unrelated work remains preserved and uncommitted.

Latest follow-up: [actual isolated Auth and Realtime acceptance](../qa/isolated-auth-realtime-2026-11-28.md)
now passes with real locally running GoTrue/PostgREST/Realtime and fresh accounts.
Token refresh/sign-in during pause, canonical updates, outsider/revoked-member
isolation, receipt replay, signout and disposable deletion passed. No existing
QA/live data changed. Supabase Cloud configuration/version parity and physical
devices remain separate; earlier statements that all Auth/Realtime work is still
unrun are superseded only for these documented local service checks.

November 28, 2026. Owner requested continuing sections A–V, excluding App Store
Connect preparation (W–AB), submission and public launch (AC–AD). Prior no-build,
no-deployment and preservation boundaries remain. No physical candidate is built
or deployed by this work. Prior unrelated uncommitted changes remain intact.

## Name analytics: selected, still separately consented

The owner chose enabled availability for the next release. Local EAS preview and
production profiles explicitly set `EXPO_PUBLIC_ITEM_NAME_ANALYTICS_ENABLED=true`.
The runtime fallback remains false when the variable is absent/false. Development
example configuration remains false. Existing binaries cannot receive this change
retroactively, and no remote EAS environment was altered.

User consent remains separate and initially off. Product analytics alone, policy
acceptance, signup consent and another household member's choice do not permit
name events. No existing preference or historical record was changed. Name
sharing is available only to signed-in users with the current separate notice;
product opt-out clears name consent and account/revision guards block late saves.

The policy already described supported chore/shopping/expense labels, PostHog,
purposes, sensitive free text, exclusions, no backfill, opt-out and erasure. Local
policy source now additionally states that accepting the policy does not enable
name sharing and SweetMate can be used without sharing names. An actual React
server render verified the wording without a site build. The policy addition is
not published because deployment remains prohibited. The existing in-app Settings
notice supplies the separate choice; there is no automatic opt-in.

## Work advanced now

| Section | Evidence / current state |
| --- | --- |
| A: source review | Reliability committed as `4409fe6`; name availability/policy as `efcf54a`. Exact prepared source identified; no accepted native candidate yet |
| B: isolated backend rehearsal | PostgreSQL concurrency/pause/legacy recovery, 69-migration replay, actual REST and actual local Auth/Realtime now pass; Cloud configuration/version parity remains open |
| C: writer inventory | Owner has current Google test-user list and offers Liana for acceptance; physical models/builds, pending journals and old tabs not inventoried |
| D: backup | Fresh single-snapshot live backup and network-isolated 92-table restore already completed; use the linked report; full service recovery remains separate |
| E–F: rollout / live invariants | Plan and preservation checks prepared; no production changes, pause, activation or rollout executed |
| G–N: candidate/device/feature acceptance | 119/119 mobile tests and workspace types pass; no candidate build or native acceptance is claimed; two-device behavior/haptics/upgrade remain NOT RUN |
| O–Q: Google | Existing demo/scope/branding package retained; local Google schedule/identity/permission/runtime tests pass. No outside-test-list account is available; real demo and verification remain open |
| R: account/provider recovery | Isolated real Auth sign-in/refresh/signout/disposable deletion and provider SIGKILL/restart tests pass; native auth/deletion, email/provider flows and Apple credential expiry/revocation remain open |
| S–T: name decision / privacy | Enabled availability selected and configured locally; separate explicit consent retained; local policy clarified |
| U: consent / erasure | Actual analytics-boundary tests pass separate consent, exact payloads, opt-out, stale notices, account switches, delayed callbacks and no backfill. Native SDK delivery/queues remain unverified; pending PostHog deletion left untouched |
| V: support | Existing support/deletion/privacy pages and monitored contact retained; no support message sent or live page changed |

Owner says no account outside the current Google test-user list is available and
Liana can be used for acceptance. That does not make Liana a disposable household:
do not alter its real chores, payments, Google data, consent or queued work merely
to pass a checklist. No account credentials were requested or used in this work.

## Additional checks and limits

Actual isolated PostgREST 14.14 acceptance now passes using the installed images
and a new internal-only Docker network, fresh database and synthetic JWT/account.
All 69 prepared migrations were applied only there. No ports were published,
real records copied, images downloaded, or existing QA tables changed.

`node scripts/reliability/test-isolated-rest-safeguards.mjs` verifies inactive-guard
legacy compatibility, required pause for activation, ordinary caller denied
resume, reads during pause, actual HTTP 503 / `08006` / `SM_WRITE_PAUSED`, actual
HTTP 409 / `PT409` / `SM_CHORE_CONFLICT`, compatible complete/undo and canonical
points. Extension loading/scheduling and Auth identity functions are substitutes;
this does not pass managed Auth/Realtime, native SDK or live deployment checks.
Initial fixture admission failed because the new database allowed only loopback
connections; the fixture now permits only its synthetic authenticator via SCRAM
on its private internal network. No real service access rule was changed.
Both containers and the internal network were removed after the successful run.

Read-only public GETs returned 200 for privacy, support and deletion pages and
confirmed existing name-sharing wording. The new policy clarification is local
only. Cloudflare email protection obfuscates contact text in raw HTML, so a literal
email-string check is not evidence of a missing contact; no mailbox delivery test
was performed.

- Provider runtime and Google schedule suites pass with substituted upstreams.
- Actual provider-handler termination suite: three mutations, three interruption
  checkpoints each, no external network; all pass.
- Dependency audit: 0 critical, 0 high, 8 moderate, 2 low. No dependency or lockfile
  was changed and no install/build was run. Remaining findings need context review
  before launch; this is not a clean bill for all dependencies.
- Remaining audited packages: yaml, uuid, qs, fast-copy, minimatch, esbuild and
  Babel. Advisory counts are not unique package counts; multiple qs advisories
  contribute to the total. Do not automatically override transitive major versions
  without reviewing runtime/build paths and compatible upgrades.
- Full website test command was intentionally not used because it invokes a build;
  the policy component was instead rendered directly in memory.
- No App Store Connect metadata, reviewer account, screenshot or submission work
  was performed. Future disclosure alignment is still necessary before release.
- No real name events, Google grants, email, deletion or user mutation was sent.

Related: [name activation package](../privacy/name-sharing-preparation-2026-11-28.md),
[fresh backup](../qa/fresh-manual-backup-2026-11-28.md),
[phone acceptance](reliability-phone-acceptance-2026-11-28.md).
