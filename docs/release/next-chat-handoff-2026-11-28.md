# SweetMate debugging and release handoff

Prepared November 28, 2026, America/New_York. Continue debugging and release
preparation while preserving existing accounts, households, roommates and data.
The app is not ready for public App Store submission. Google audience publication
and the PostHog DPA are complete; Google verification and physical-device
acceptance remain open.

Repository baseline at handoff creation: `main`, commit `ddbacfc`, synchronized
with `origin/main`. External-service facts below were verified during the November
28 work; recheck a service before making a consequential change to it.

## Start here

1. Use `/Users/lianawarnakulasooriya/Downloads/Homie2-main` and read its
   `AGENTS.md`. This is the canonical app checkout. The Desktop/Homie checkout
   and Downloads/Homie are not the active app source.
2. Read [current release readiness](public-release-readiness-2026-11-27.md),
   [phone acceptance](phone-acceptance-2026-11-27.md), and
   [vendor execution record](../privacy/vendor-review-2026-11-28.md).
3. Inspect current Git status and running preview processes. Preserve the
   pre-existing edits and QA records described below. Confirm the source commit
   before deciding whether a reported problem concerns build 54 or current main.
4. Continue authorized local fixes and meaningful tests. Prioritize the remaining
   concurrency, recovery, provider and device gaps. Report exact limitations;
   passing browser fixtures does not establish that the installed iPhone is fixed.

All repository paths below are relative to the canonical checkout unless stated
otherwise. The dated reports contain historical sections; use their latest
follow-up and the verified state in this handoff rather than an older status.

## Owner instructions and release boundaries

- Work on `main` by default and preserve unrelated uncommitted changes. Ordinary
  debugging and local fixes are authorized; do not stop to request approval for
  each reversible implementation choice.
- **Do not buy anything, upgrade plans, start a new native/TestFlight build,
  upload/distribute a build, publish an OTA update or submit a public store
  release without a new explicit instruction for that action.** The latest
  request deliberately excluded purchases and a new TestFlight build.
- The paid branded authentication domain `auth.sweetmate.info` is deferred.
  Preserve the working Supabase project, Google client and callback. Do not rotate
  secrets or create a replacement project to polish the sign-in address.
- Preserve real PostHog analytics history. Only the specifically approved
  disposable audit profile and its two synthetic events were targeted for erasure.
- The owner deferred recording the Google demonstration. Do other independent
  work now; do not repeatedly request that video or create duplicate reminders.
- Preserve real households, including the previously discussed A63BDD11 household.
  Use clearly disposable local QA data for destructive tests. Prior permission to
  delete one named fixture is not permission to erase other records.
- Follow the current session's actual tool permissions and browser policy. This
  handoff does not grant credentials, legal signature authority or new access.
  Never put secrets, private addresses, signed agreements or reviewer passwords
  into chat, Git, public web assets or Expo public variables.
- The owner described SweetMate as a noncommercial hobby. Android launch can wait;
  Android push notifications, location and microphone access are not required.

## Current delivery state

| Area | Verified state | What remains |
| --- | --- | --- |
| Installed iPhone app | Last owner-reported version is 1.0.0 (54). It predates the latest recovery, durability, invitation and exact-black corrections. | Verify the owner's current installed number before diagnosing a new report; test a new candidate only after release authorization. |
| Latest app source | Fixes are committed on main, including the integration merge `ca72f10`. The latest `ddbacfc` commit records Google/DPA/privacy results. | Physical-device acceptance and the open issues below. |
| Production backend | Six subsequent reliability/security migrations are deployed through `202611270003`; updated Calendar and feedback handlers deployed. | Device and real-provider checks, backup operations, credential/access review. |
| Website | Existing Cloudflare Pages Free project `sweetmate-website` serves sweetmate.info. Privacy, support, deletion and confirmation pages are live. | Maintain accurate disclosures and native confirmation/deletion acceptance. |
| Google | External / In production in `homie-502522`; Calendar and Tasks APIs enabled. | Branding appeal, actual demo video, scope review and an outside-test-list account test. Warning and 100-user unverified cap remain. |
| PostHog | Project 719267, US Cloud, Free, owner MFA enabled, corrected DPA Signed. | Final asynchronous event purge and native consent/network acceptance. |
| Sentry | No production project/account EAS DSN or upload credential; reviewed app does not initialize it without consent and a DSN. | Review vendor settings before any future activation; do not create an account just to complete a checklist. |
| iOS SDK | Build 54's signed archive used iphoneos27.2 / Xcode 27.2; minimum iOS 16.4. | No outstanding SDK upgrade established by the earlier Apple warning. |

Build 54 was externally available when checked November 26, with approved beta
review and the existing public tester invitation. This is historical distribution
evidence, not a new live App Store Connect check. Details:
[testflight-54.md](testflight-54.md). App Store Connect app ID: `6794171916`.

## App behavior and regressions to preserve

### My Sweet and visual design

- Dismissing My Progress/caught-up summary must remove the horizontal Calendar
  heading and separate calendar card. The week becomes an attached header below
  the greeting/actions, slides away gently on downward scroll, and returns on
  upward scroll. Saved compact mode must produce the same presentation.
- This failure was reported repeatedly on the actual phone. Build 54 already
  contained the earlier calendar implementation; simply claiming it was absent
  from the bundle was disproved. A saved-layout state mismatch reproduced locally.
  Current code uses one `calendarHeaderMode` and changes the native parent list
  identity across modes. Native view retention remains a hypothesis for the exact
  post-X symptom, not a proven iOS root cause.
- Dark pages, task rows, lists, cards and ordinary sheets now share exact opaque
  `#000000`. Earlier build 54 used charcoal fills, so its gray appearance was
  present in the shipped styles. Light appearance is preserved.
- Keep liquid glass only for buttons and navigation controls. Filter controls use
  the chosen accent; they remain buttons. Preserve semantic tokens, Inter fonts,
  reduced motion/transparency and accessibility. Read the repository Apple-design
  skill before UI changes.
- Google items and chores should have equal row sizing and immediate satisfying
  check/jiggle feedback. Network saves must not replace the check with a spinner
  or reload the list. The progress ring closely surrounds the checkbox.
- Day runs before 18:00; Night begins at 18:00. Unchecking an item must clear a
  false caught-up state. Upcoming begins collapsed. Assigned-shopping content is
  hidden when there is nothing assigned to the current member.
- Tap the My Sweet plus to add a chore; long press opens quick-add choices. Keep
  the remote main changes that added this behavior. An effect-order bug that
  immediately closed the Shopping editor on first quick-add was fixed after merge.

See [calendar diagnosis](../qa/calendar-header-build54-2026-11-26.md),
[exact black surfaces](../qa/black-content-surfaces-2026-11-27.md), and
[full action audit](../qa/full-action-audit-2026-11-26.md).

### Household chores and other lists

- Both members can edit household setup without losing roommates or saved data.
  Setup completion and chart approval are separate statuses.
- Chart restart creates a new review state: everyone is pending, chart status is
  incomplete until all required approvals, and other roommates are alerted.
  Stale approvals must not authorize a newer proposal.
- Always me / Never me changes rebuild the proposal; Send for approval leaves
  everyone, including the creator, pending. Preserve the creator controls and
  visible approval roster; do not restore the intrusive popup for every approver.
- Show average weekly workload after rotation; separate dishwasher loading and
  unloading. The next-week preview loops after everyone has had a turn at each
  rotating chore. Applied chores need actual due dates and immediate visibility.
- Group's ordinary chore list shows this week's work; later occurrences belong
  in its calendar. Random tasks disappear from the top when claimed or completed.
  Up for grabs lasts 24 hours before random assignment; assigned work is due
  24 hours after assignment.
- Sweet Essentials/shopping deletion must survive sync and relaunch. Parent-list
  saves must finish before child-item saves, and a success message is not evidence
  of persistence. Preserve saved ordering and protection against stale resurrection.
- Borrowing supports self records and an Other owner with a required name. Verify
  actual persisted saves and private/shared visibility, not just form dismissal.
- Preserve per-household Google import setup and per-account hidden tabs. At least
  one navigation tab must remain visible.

## Google integration and deferred verification

Working project: `homie-502522`, client **SweetMate Calendar Server**. Keep the
existing callback `https://eqnogaftebuqfwwelbdx.supabase.co/auth/v1/callback`.
Existing credentials were repaired and the owner confirmed Calendar connection
worked earlier. That does not certify all current live scope/refresh/Tasks cases.

A user's Google authorization is account-wide; importing selected calendars and
Tasks is configured separately for each household. A new household should offer
setup rather than silently inheriting another household's choices. Connected
users manage Google from Settings; the My Sweet connect hyperlink disappears
once that household is configured. Imported events/tasks open details, and
completion checkmarks stay inside SweetMate. Roommate activity shares only
optional Busy/end time, not Google event titles or descriptions.

Installed build 54 requests `calendar.events`, `calendar.calendarlist.readonly`
and `tasks.readonly`, plus identity scopes. Updated source replaces the broad
event permission with `calendar.events.readonly` and `calendar.events.owned`.
Export targets the primary calendar on an explicit action. Backend accepts both
legacy and narrow grants. Do not remove the declared legacy scope while supported
installed clients still request it, or claim narrow permissions are already shipped.

The November 28 automatic branding check flagged the existing house logo as
insufficiently distinctive. The manual-review route opens a combined branding and
data-access form. It requires a real YouTube demo URL and scope justification.
A source-checked 902-character explanation was entered, but Google keeps Save
disabled without the video. **No branding appeal or verification request was
submitted.** The existing icon was not replaced, and no fake demo URL was supplied.

The entire explanation, appeal draft, exact scopes and real-demonstration script
are in [the submission package](google-verification-submission-2026-11-27.md).
Use that file if the unsaved Chrome draft disappears. The existing persona
launcher does not configure real OAuth and is not valid consent-demo evidence.
A genuine staging demo is an option; a new TestFlight build is not inherently
required just to finish Google's configuration. Label the actual platform and
permissions truthfully and keep personal content, passwords and tokens out of video.

A private reminder is confirmed on the owner's approved connected Google Calendar
for **November 29, 2026, 10:00 AM America/New_York**, with a popup at the start and
no external guests. Codex automation creation was blocked; the Calendar fallback
was explicitly approved and verified by read-back. Do not create another reminder.
The separate existing branded-sign-in reminder for December 2 concerns the paid
auth domain, not this Google verification video.

## Privacy and vendor results

- Updated privacy is live at https://sweetmate.info/privacy. Support and deletion
  instructions are https://sweetmate.info/support and
  https://sweetmate.info/delete-account. The website is not on the inaccessible
  legacy Sites project anymore. Do not repeat that migration or repoint DNS.
- PostHog has one owner, no pending invites, individual MFA enabled, no session
  replay/autocapture/web-vitals/dead-click capture, no configured outbound exports,
  client-IP discarding on, GeoIP paused, and the location-metadata filter active.
  Free event retention is one year; profiles have separate expiry/deletion behavior.
  Existing real history remains untouched at the owner's request.
- The original unsigned DPA naming only SweetMate was cancelled with specific
  owner approval. The corrected agreement names the legal operator; the owner
  entered the address privately and signed. PostHog shows **Signed** and Download.
  PandaDoc offers the signed PDF. Do not generate another DPA or ask for signature
  again. A separate local PDF download was not verified; do not claim it was saved.
- The erasure drill targeted only **SweetMate privacy audit — disposable test**.
  Vendor response: one person found/queued, associated events queued, no errors.
  Subsequent person lookup returned 404. Final event/storage/backup purge remains
  asynchronous; 404 is not proof of physical erasure. Do not issue another delete
  just because cleanup is pending. The synthetic target was UUID
  `2c45dc87-71d7-5c74-989d-781a7419c509`, distinct ID
  `sm_privacy_audit_20261128_a760eafa77964b59a3acf9cda6978949`.
- The production vendor-erasure support queue had zero requests in the read-only
  aggregate check, with RLS and no ordinary-client SELECT. Other-device analytics
  identifiers are not centrally mapped; account deletion's vendor erasure remains
  an operational responsibility, not a proven automatic global purge.
- Chore/expense/shopping item-name analytics was requested earlier but remains
  gated off. Do not enable it before separate consent, policy and store work.
  Google event/task content and credentials remain excluded from telemetry.
- The owner wants no location tracking. Do not add GPS or restore IP-derived
  analytics location. Manual Home status still exists and the owner said it means
  physically at home; reconcile that voluntary presence feature with privacy/store
  wording rather than treating absence of GPS as proof no presence data is shared.

[Vendor processing checklist](../privacy/vendor-processing-checklist.md),
[verified service state](../privacy/vendor-review-2026-11-28/verified-state.json),
[erasure acceptance evidence](../privacy/vendor-review-2026-11-28/erasure-test-result.json).

## Security and reliability already implemented

Production Supabase project: `eqnogaftebuqfwwelbdx`. Shared state lives in
`artifacts/mobile/context/AppContext.tsx`; use the singleton client in
`artifacts/mobile/lib/supabase.ts`.

- Native sessions use AES-GCM ciphertext in AsyncStorage with a small protected
  SecureStore key. Migration, serialization and logout tombstones have tests;
  actual Keychain/Keystore behavior remains a device check.
- Real email recovery, expired/used-link handling and secure password changes
  replace the obsolete local-account flow. Signup/change requirements are
  12–128 characters; old shorter passwords can still sign in. Production minimum
  12 and email confirmation are enabled. The owner received the one authorized
  production recovery test email; no reset was consumed. Supabase admin MFA is on.
- Pagination uses consistent complete ordering. Production's verified row limit
  is 1000; local tests covered 1257 rows beyond that cap.
- Durable account-scoped mutation journals stage supported writes before sending.
  Stable operation receipts make retries duplicate-safe. Pending/failed notices
  and explicit Retry preserve the immediate completion animation. Passwords,
  OAuth tokens and Authorization headers are excluded from journals.
- Removed members need fresh account-bound invitation/host approval. Revocation,
  rotation, pause, expiry and abuse limits exist; the new host UI needs the next
  client update. Do not weaken production admission to accommodate old UI.
- Google token tables deny ordinary client access. Auth user and Google subject
  are checked; refreshed actual scopes are validated. Worker access is separate.
- Production rollout preserved counts of 16 households, 20 active memberships and
  20 accounts at that checkpoint. A private database backup and isolated restore
  preceded rollout. Those counts are historical, not a fresh production census.

See [security action plan](../security/security-action-plan-2026-11-27.md),
[durable operations](../qa/durable-saves-2026-11-27.md),
[recovery](../qa/password-recovery-2026-11-27.md),
[pagination](../qa/pagination-2026-11-27.md),
[invitation controls](../qa/household-invitations-2026-11-27.md), and
[save feedback](../qa/save-feedback-2026-11-27.md).

## Open debugging and release work

1. **Concurrent independent writes:** household points are still a shared snapshot.
   Replay safety does not prevent different devices racing independent score
   changes. Reproduce and design a transactional server solution before claiming
   concurrent points accounting is safe. Same-account browser tabs also lack a
   shared transactional outbox.
2. **Phone acceptance:** use [the detailed sheet](phone-acceptance-2026-11-27.md).
   Highest priorities are the calendar header, exact-black cards, preserved sign-in,
   chart approval/restart, permanent list deletion, borrowing saves and quick-add,
   offline force-quit recovery, no duplicate points/payments and actual haptics.
   Record device/iOS/version/build/source and initial persisted settings.
3. **Real provider and account flows:** test partial/denied/wrong-account Google
   grants, Calendar and Tasks import, refresh/revoke/reconnect, export duplication,
   native recovery/confirmation, Apple sign-in/revocation and account deletion.
   Use disposable accounts; obtain any required action-specific permission.
4. **Operational security:** review remaining admin access/MFA and Apple credential
   expiry, production log handling, manual backup schedule and full-service restore.
   Free Supabase has no scheduled backups. The completed dump/restore did not cover
   Storage objects, settings, secrets, schedulers or live Auth recovery.
5. **Dependencies:** the last scans had zero critical/high matches, with 8 moderate
   and 2 low workspace findings and 1 moderate and 1 low website finding still
   documented. Review real exposure and compatible remediation; recheck before
   actual release. Do not label all dependencies risk-free.
6. **Google and store completion:** resume the deferred video/branding/scope review
   when the owner is ready, then test an account outside the old test list. Reconcile
   privacy labels, manual presence status, screenshots, description, age rating,
   trader answer, public URLs and existing reviewer login with the accepted build.
   The dedicated Apple dummy-household account already exists; keep its password
   in private storage/App Store Connect, not this file. Final submission remains
   separately controlled by the owner.

Local source fixes and isolated tests can proceed while the video/build are
deferred. A future native release needs a fresh explicit request; build and store
submission should not be inferred from a request to debug or prepare materials.

## Testing evidence and limits

At the last integrated app-source check after `ca72f10`:

| Check | Evidence |
| --- | --- |
| Workspace typechecks | Passed |
| Mobile test programs | 117/117 passed |
| Local Auth/RLS/RPC invitation audit | 14 groups passed |
| Local SQL policy/business-rule suites | 11 passed |
| Deno feedback tests | 7/7 passed with patched import map |
| Website HTML and static/auth checks | 10 + 9 passed; live public HTTP checks passed |
| iOS, Android, web JavaScript exports | Passed; not native archive/device tests |
| Earlier termination tests | 82 real child-process mutation cases plus 3 provider-model cases |

These checks are dated results, not tests rerun while creating this handoff.
The earlier broad UI audit reported 59 scenario observations, including failures
and retests; it was not an exhaustive pass percentage for the whole app.

Browser personas use real local app/database flows but do not certify physical
haptics, native keyboard/sheets, gestures, Keychain, EventKit, push or provider
consent. Some provider tests use substitutes. Child-process SIGKILL tests are not
physical app force-quits. Durability starts after storage acknowledges a journal
write; it cannot promise recovery after an unfinished write, storage failure,
uninstall or device loss. Unsubmitted form text is outside the accepted mutation
journal. Last audit found no usable Xcode/simctl on this Mac; check the current
environment before planning a simulator run.

For mobile source changes, run from the canonical root:

```sh
pnpm run typecheck
pnpm --filter @workspace/mobile run test
```

Use targeted regressions that reproduce a failure first; broaden testing when
changes, failures or unresolved concerns justify it. Do not rerun the entire
suite for a documentation-only edit.

A local browser export is:

```sh
pnpm --filter @workspace/mobile exec expo export --platform web --output-dir /tmp/sweetmate-v2-web
```

Read `homie-web/AGENTS.md` and `homie-web/README.md` before website changes. Deploy
only reviewed static `out/` assets to the existing Cloudflare Free project,
preserving `/auth/confirm`, the callback scheme and email/verification DNS records.
Do not upload source, env files or privileged keys.

## Personas and browser continuity

The Avery/Blake launcher is normally http://127.0.0.1:4172, with independent
sessions on ports 4173 and 4174. Both share a local database. Preserve their saved
households and data; completed setup on one fixture is not proof that onboarding
or legacy repair is correct for every household.

Read `scripts/qa-browser/README.md` before restarting. Its wrapper can use a managed
checkout under `.sweetmate-qa/`, follows GitHub main, and may retain a last successful
bundle after a failed update. Verify the running SHA, process working directory,
served source and local API before testing. This explains another possible source
of persona-versus-phone differences. Never seed or reset production while repairing
that launcher. The gitignored QA folder includes private fixture passwords and
must not be shared or committed. Do not assume an old server or browser tab is
still running in the next chat.

For service UI, the authenticated owner session was Chrome profile Liana. Use a
fresh tool inventory and current visible state; old tab/node IDs and browser
variables do not carry over. Prefer connected service tools when sufficient.
PostHog is already connected; do not reinstall/reconnect it without a real need.
The Google verification draft may remain open, but the submission package is the
durable copy. Never copy a PandaDoc tokenized signing URL into this handoff.

## Git preservation and useful commits

Pre-existing changes at handoff creation:

- `docs/qa/full-action-audit-2026-11-26.md` has an unrelated leading-whitespace edit.
  Preserve it; do not stage it as part of new work.
- Several untracked screenshot/evidence directories exist under `docs/qa/` and
  `docs/privacy/location-privacy-2026-11-27/`. They include browser context and DNS
  snapshots. Inspect before sharing, and do not bulk-add or delete them.
- This new handoff is a separate local documentation artifact. Recheck Git status
  rather than assuming the entire working tree is clean.

| Commit | Purpose |
| --- | --- |
| `9f894cb` | Reliability/security backend migrations |
| `1f40495` | Narrow Google grants and compatible server validation |
| `23f9d08` | App auth protection, recovery, pagination, durable saves and dependencies |
| `93b70cf` | Cloudflare website workflow and dependencies |
| `ca72f10` | Integration with remote quick-add work and editor fix |
| `0f7b79a` | Published privacy/retention and vendor checks |
| `f9d71c2` | Verified PostHog MFA and privacy controls |
| `ddbacfc` | Google Production, signed DPA, reminder and synthetic erasure evidence |

The remote Git URL still uses the old homiev2 name and GitHub redirects to
`lianawarnaku/SweetMate`. That redirect worked; it is not a reason to replace the
repository or force-push.

## Prompt for the next chat

```text
Read /Users/lianawarnakulasooriya/Downloads/Homie2-main/AGENTS.md and
/Users/lianawarnakulasooriya/Downloads/Homie2-main/docs/release/next-chat-handoff-2026-11-28.md.
Continue SweetMate debugging and release preparation from that verified state.
Preserve existing work and real data. Do not buy anything or start/push a new
TestFlight/native build, OTA or public store submission without my explicit request.
The Google video is deferred and already has a calendar reminder; the DPA is signed.
Start with independent unresolved bugs and tests, and clearly distinguish local
proof, deployed backend changes and checks still needing my actual phone.
```
