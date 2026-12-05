# SweetMate launch preflight — December 5, 2026

Subsequent authorized release: [build 64](testflight-64-2026-12-05.md) is verified
available to both TestFlight groups. The observations below retain their original
build-63 identity; execute the current owner checklist against build 64.

Canonical main, reviewed head `6df4eb1`. Existing uncommitted changes preserved.
Candidate **1.0.0 (63)**, source `e5bac10627af97bff10efe4994ba5cb0d7717432`.
This is the current evidence-based handoff, superseding historical remaining-work
claims only for checks explicitly listed below. **Public launch is not ready.**

## Fresh automated checks

- Workspace typecheck: PASS.
- Mobile tests: **150/150 PASS**.
- Isolated real PostgreSQL/Auth/PostgREST/Realtime ES256 rehearsal: PASS with
  **80 migrations**, 3 synthetic users, private network, no host ports. Verified
  refresh/sign-in during write pause, HTTP 503/read behavior, canonical points and
  completion events, stale conflict, undo, receipt replay, outsider isolation,
  membership revocation, signout and disposable deletion. Only this run's new
  containers/network were removed. Hosted configuration/native UI are not certified.
- Website build/static export and **19/19 rendered/export checks PASS**. Production
  seven-path verification passed: expected content, TLS, CSP/referrer headers,
  no-store auth confirmation and true 404. No publication was needed.
- Fresh audits: workspace 0 critical/0 high/4 moderate/3 low; website 0 critical/
  0 high/0 moderate/9 low. These are source audits; build 63 predates the latest
  tooling patches. Major tooling upgrades were not introduced for checklist credit.

Two harness prerequisites were resolved without changing product code: the static
export needed the existing production **public** client configuration; a temporary
linked-database credential expired before a follow-up read and was refreshed.
The generated connection script is removed after the final read.

## Fresh production and backup checks

- Read-only SQL: **80 migrations**, latest `202612050005`; writes open,
  **completion guard inactive**. Existing reminder cron active at `*/15 * * * *`;
  last four observed runs succeeded. No real reminder was sent.
- Auth health HTTP 200; unauthenticated outstanding-reminders invocation HTTP 401.
- Erasure queue RLS enabled, ordinary-client reads denied; member/anonymous guard
  activation, member write-pause and member reminder-claim execution denied.
  The app's vendor-erasure queue has zero pending rows; this is distinct from
  PostHog's still-unverified synthetic deletion and does not close that case.
- Existing Apple reviewer login succeeds against production and sees its fictional
  two-person household, three chores and one expense. No new fixture was created.
- Storage currently has **zero object rows**. This does not promise future object
  backup coverage or establish no data at other providers.
- Latest December 4 archive SHA256 still matches its verified restore manifest.
  Earlier restore evidence covers 110 tables and 131 foreign keys. No live restore
  or redundant new snapshot was performed. Refresh near the next consequential
  cutover and reconcile post-snapshot writes before any recovery.

## Fresh Apple draft and binary checks

- Existing official API credential verifies iOS version 1.0 is
  **PREPARE_FOR_SUBMISSION**, selected build **63**, release **MANUAL**.
- Build is VALID, App Store eligible, not expired, encryption exemption recorded.
- Name/subtitle, description, promotional text, keywords, support/marketing/privacy
  URLs, review contact and existing reviewer credentials are present. Primary
  category Lifestyle, base price free, 175 territory availability records returned.
  This verifies the current configuration, not a new commercial/territory decision.
- Age-rating declaration inspected. Shared Location No remains consistent with
  the current **Available/sleeping/do not disturb** status semantics and no GPS.
  Earlier checklist references to physical Home presence are historical. Private
  household lists are not a broadly distributed social feed. No unsupported new
  age-rating answer was entered.
- Screenshot inventory: **zero sets**. Real native screenshots still needed.
- Exact retained IPA hash matches release evidence. Codesign deep/strict verification
  passed; valid production profile expires **July 24, 2027**; SDK `iphoneos27.2`;
  device family `[1]` (iPhone only); **15 privacy manifests parse successfully**.
  Profile expiry is not the expiry of the Apple OAuth client secret.
- Browser App Store Connect Business page required renewed sign-in after refresh.
  Account agreements/membership/trader status therefore remain owner-only checks.
  No review submission, legal acceptance or release action was performed.

## Fresh Google and privacy checks

- Google Verification Center: branding not shown and data access not verified.
  Combined preparation form reports missing scope justification/demo video and
  disables Confirm. Existing logo-identity finding unresolved.
- Two Web clients remain listed: SweetMate Calendar Server and Homie Client.
  No client/secret/scope was removed. Current build uses narrower Calendar scopes;
  legacy support/coverage requires the accepted-client transition first.
- Prepared clean scope and appeal text in the
  [Google review package](google-review-package-2026-12-05.md), plus an exact owner
  recording sequence. No placeholder URL, fabricated consent or review was submitted.
- Exact PostHog synthetic query (original person, November 28–30 UTC window):
  one `$identify` and one `sweetmate_privacy_erasure_audit` still returned.
  Original deletion not repeated; no real-user payloads queried or history removed.
- Fresh PostHog retention: default and plan maximum **12 months**, no custom
  organization/project period. Retention is not proof of this deletion's completion.
- Provider retention/backup/log distinctions documented from current official
  sources in the [operations runbook](launch-operations-2026-12-05.md).
  Account-specific physical purge/security-log durations remain explicitly unknown.
- Prepared a private, unsent follow-up for the existing synthetic request. Sending
  it needs the owner's specific messaging instruction or owner action.

## Reconciliation with the original A–AD list

| Original item | Current status |
| --- | --- |
| A — fixes committed | DONE; no new product-code change needed in this preflight |
| B — service rehearsal | PASS again on 80 migrations; hosted/native acceptance remains separate |
| C — older-client inventory | OWNER INPUT: actual devices/builds and pending/offline work |
| D — backup/recovery | Database restore/checksum PASS; independent custody/account recovery OPEN |
| E — coordinated rollout | Compatible stages DONE; guard activation/cutoff awaits C and phone acceptance |
| F — preserve existing data | Deployment comparisons previously PASS; no production data writes this run |
| G — candidate identified | DONE: 63 selected and signed artifact verified |
| H/I/J — upgrade/concurrency/offline | Local/service evidence PASS; native cases NOT RUN |
| K/L — financial/shared features | Prior six-person API/browser suite PASS; final phone walkthrough OPEN |
| M/N — native/accessibility/sign-off | Owner observation and acceptance record required |
| O/P/Q — Google review/demo/accounts | Draft package READY; video, approvals and external-account acceptance OPEN |
| R — auth/deletion | Isolated flows/reviewer login PASS; native flows, provider revocation/secret expiry OPEN |
| S — name analytics release choice | DONE in current source/candidate; separate consent remains required |
| T — disclosures | Apple/public policy reconciled December 4; live website rechecked PASS |
| U — analytics proof | Local consent suites PASS; native queue/consent and vendor purge OPEN |
| V — support | Public routes PASS; owner previously confirmed inbox monitoring |
| W — account readiness | API works; membership/legal declarations require renewed owner sign-in |
| X — listing | Present and freshly inspected; no further text needed before acceptance evidence |
| Y — screenshots | OWNER CAPTURE required; agent can prepare/upload originals afterward |
| Z — binary submission checks | Signature/profile/SDK/manifests/encryption PASS; final Apple validation occurs at submission |
| AA/AB — reviewer/manual release | DONE and freshly verified; notes correctly retain outstanding Google acceptance |
| AC/AD — submit/review/launch | Wait for gates, explicit submission decision and later manual public release |

## Deliverables and owner handoff

- [Exact owner actions and phone result sheet](owner-launch-handoff-2026-12-05.md).
- [Ready Google review text and gates](google-review-package-2026-12-05.md).
- [Monitoring, preservation, recovery and provider retention](launch-operations-2026-12-05.md).
- Private evidence/draft: `Downloads/SweetMate-release-evidence/2026-12-05-launch-preflight/`.

Prepared all available independent work. Remaining agent execution depends on
phone/video/screenshots, vendor responses, owner account access or release gates;
it is not certified complete. No purchase, new credential, guard activation,
TestFlight build, review submission, external message or public release occurred.
The paid branded login domain stays optional/deferred.
