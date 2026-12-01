# Optional nudge notifications and expense actions

December 1, 2026. Local preparation on canonical main. The owner clarified that
notifications are sent **only when another member nudges**, with no SMS and no
automatic chore/due-date/expense reminders. The explicit TestFlight build hold
remains in force. No feature migration, function, website update or app release
was deployed; existing data/accounts/queues were not changed.

## Prepared behavior

- After launch/setup is ready, an optional iPhone explanation offers Enable
  notifications and Not now. Mount/sign-in/foreground refresh never requests OS
  permission. Only the explicit enable action can request it. Not now is saved
  locally per account and on the server when connected. Declining does not block
  the app. Settings links to phone settings after denial; registration failures
  have a retry control. Provisional/quiet OS delivery remains allowed but is not
  labelled confirmed pop-up delivery.
- Settings offers master housemate-nudge, chore-nudge and expense-nudge switches,
  quiet hours with validation and a named timezone, and a current-timezone action.
  Server defaults initialize without overwriting an existing account's choices.
  Updates send only explicitly changed fields so another device's unrelated opt-out
  cannot be silently overwritten. Late responses are ignored across account
  switches and newer saves.
- Foreground uses NudgeToast, with system banner/list/sound suppressed. A displayed
  toast remains through its seen acknowledgement, but seen nudges do not pop again
  on reopening. A tapped system notification is suppressed locally and acknowledged
  server-side. Queued sends recheck seen state, preferences, quiet hours, active
  memberships, device ownership/registration and current target state before send.
  A provider-accepted/in-flight notification cannot be recalled; no exactly-once
  phone-display guarantee is made.
- Expense rows have a three-dot action opening their existing details/actions
  sheet. Nudge… offers only outstanding shares to the payer. A nudge never changes
  the expense or transfers money. The server enforces active membership, payer
  identity and canonical remaining cent balances, with one nudge per recipient/
  expense per 24 hours and a recipient-wide one-minute cooldown. A retry reuses the
  same intent UUID while the action remains mounted; server cooldowns also protect
  against a new intent after navigation/restart.
- Expense nudges appear in the inbox. Push and inbox taps route to the referenced
  expense only after ownership/access checks; cross-household navigation waits for
  that household and expense data. Payload-provided arbitrary URLs are ignored.
- Each active household member's Settings row gets a bell: on, crossed off, or not
  confirmed. These are limited summaries based on preferences and device checks
  within 24 hours, not guaranteed current Focus/banner delivery. Offline/stale/
  never-registered states are not falsely reported as enabled. Status refreshes
  when Settings/app becomes active and periodically while active. Only owners
  retain removal controls; no new member-management permission is granted.
- Private tokens and per-device settings are never returned to housemates. The
  prompt/settings disclose the shared summary. The source privacy page explains
  this and generic push content; the public website was not changed. Account
  deletion cascades the added private preference/status records.
- iPhone push is implemented. Android/web retain their existing in-app-only
  policy; no FCM permission/capability or credential change was introduced.

## Verification

- Workspace typechecks and all **123 mobile test files pass** in the final
  validation logs below. Added behavior tests cover explicit permission requests/denial,
  foreground presentation, registration refresh/teardown, owned expense tap routes,
  quiet hours/timezones/DST, stale settings responses/account isolation, worker
  reauthorization and seen/tapped-nudge deduplication.
- The actual disposable PostgreSQL/Auth/PostgREST/Realtime rehearsal passes all
  70 migrations with ES256 sessions. New SQL regression tests expense authorization,
  idempotency/cooldowns, unchanged expense records, independent preference edits,
  default initialization, private grants, bell states, seen-state suppression,
  quiet hours, device unregistration and full repayment. SQL fixture work rolls
  back. Services use preinstalled images, internal-only networking and no host
  ports; only new containers/network are removed. Existing QA/production untouched.
- Two early full-service runs reached/passed the SQL regression but hit a Realtime
  startup transport race. The harness now waits for the tenant HTTP health check,
  rather than only completed database migrations. Subsequent full runs pass.
  Local GoTrue v2.192.0 is not hosted GoTrue version parity.
- Browser component preview at 375 px checked invalid-time feedback, toggles,
  optional prompt dismissal/enable, expense recipient actions/confirmation and all
  bell states. This used simulated preferences, backend responses and OS permission;
  button/surface/icon adapters are used for preview. Final source also adds
  the shared-status disclosure and a scrollable large-text prompt. It is not an app build or proof
  of native permissions, delivery or APNs credentials. Screenshots contain synthetic
  data only: [settings/bells](nudge-notifications-2026-12-01/settings-and-bells-preview.jpg),
  [prompt](nudge-notifications-2026-12-01/permission-prompt-preview.jpg),
  [expense action](nudge-notifications-2026-12-01/expense-nudge-preview.jpg).

Logs: `/tmp/sweetmate-nudge-types-final.log`,
`/tmp/sweetmate-nudge-tests-final.log`, `/tmp/sweetmate-nudge-isolated-final.log`.
Private service evidence:
`/var/folders/p5/03v61xrd27qgn88g8w87k_k00000gn/T/sweetmate-isolated-services-W6zEcI/verification.json`.

## Release prerequisites — not performed

Keep the additive `202612010001_nudge_notification_preferences.sql` and updated
`nudge-push` worker together. Before any later authorized rollout, back up and
verify the actual target, apply only the reviewed migration, verify function/
column grants and existing-data invariants, then deploy the matched worker.
Existing scheduler/worker credentials are reused; do not create a reminder
scheduler, enable SMS or send test pushes to real members automatically.

Only after explicit authorization for an updated candidate can the new UI and
phone behavior be tested. Build 57 does not contain this work (or the prepared
household-startup correction). No new native build, TestFlight submission,
distribution, OTA, public App Store change or public website deployment occurred.
