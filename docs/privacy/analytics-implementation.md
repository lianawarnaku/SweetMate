# SweetMate analytics and diagnostics

November 28 owner decision: name analytics is selected for the next release.
Local preview/production EAS profiles now set the availability flag to true;
the separate per-user name choice remains off until explicitly enabled with
current Product analytics/name-notice consent. Accepting the privacy policy or
signup consent never opts users into names. The local policy explicitly explains
that distinction. No build, website deployment, remote environment or existing
user preference was changed. Earlier disabled-release-flag statements below are
historical; device/network acceptance and store alignment remain release gates.

Updated 2026-11-26. The single vendor boundary is
`artifacts/mobile/lib/analytics.ts`. New behavior ships only in a new app build;
this implementation does not release to TestFlight or change remote vendor configuration.

## Consent

First-time signup presents an optional, initially unchecked checkbox directly
beneath Create Account, with a link to the Privacy Statement. Checking it opts
into both product analytics and sanitized crash reporting. Leaving it unchecked
does not block signup and leaves both categories off. The former consent modal
is no longer shown, and sign-in does not depend on a telemetry choice.

The selection is persisted only for the successful signup attempt and account.
Email-confirmation flows stage the account-scoped choice without initializing
SDKs. Existing accounts retain their saved choices. Cancelled and failed OAuth
attempts do not enable collection. A fresh signed-out screen discards legacy
anonymous consent so another person cannot inherit it. Settings retains separate
product-analytics and crash-reporting controls for later changes. A separately gated
name-sharing choice is prepared below; existing consent never enables it.

## Identity and measurement

Preferences and random `sm_*` analytics IDs remain scoped to the account on
this device. Existing accounts retain their opaque IDs. Sign-out resets vendor
identity; account deletion removes local preferences, IDs, and first-event
markers. Vendor-side deletion remains an owner procedure, not a local deletion.

There is no refusal event, pre-consent event queue, or historical backfill.
Active-session opt-in records `analytics_consent_granted` with source `signup`
or `settings`; legacy event sources remain recognized. Collection begins only
once the saved choice permits it. SDK transitions remain serialized with revision
guards, and auth success stays tied to the current attempt so a late response
cannot reactivate a signed-out account.

IDs are per account **per device**, not global account IDs. Multi-device use,
reinstall/storage clearing, and consent coverage limit unique-user and retention
interpretations. Household identifiers and group profiles are not sent.

## What is recorded and why

| Events | Purpose |
| --- | --- |
| `app_opened`, `screen_viewed`, `app_active_time` | Returning usage, navigation adoption, engaged foreground time |
| `auth_started`, `auth_succeeded`, `account_created` | Opted-in auth conversion; account_created is confirmed email signup only |
| `onboarding_started`, `onboarding_step_viewed`, `onboarding_step_completed`, `onboarding_completed`, `onboarding_cancelled` | Setup drop-off, skipped steps, first/additional household flows, preferences setup |
| `sweet_created`, `sweet_joined`, `sweet_switched` | Household adoption and switching |
| `invite_copied`, `invite_shared`, `first_sweetmate_invited` | Invite actions; copied/shared is not proof someone joined |
| `chore_created`, `chore_batch_created`, `chore_completed`, `chore_undone`, `chore_deleted`, `first_chore_created`, `first_chore_completed` | Chore adoption, first tracked value, ongoing actions and undo |
| `chore_plan_created`, `chore_plan_applied` | Successful planner proposal/apply RPC calls and coarse chart size |
| `shopping_list_created`, `shopping_item_added`, `shopping_item_completed`, `shopping_item_reopened` | Shopping adoption and completed/reopened actions |
| `expense_created`, `expense_repayment_recorded`, `iou_settled` | Expense use, partial/final repayment, settlement with manual/repayment source |
| `borrowing_item_added`, `borrowing_return_requested`, `borrowing_item_returned`, `borrowing_return_undone` | Borrow workflow with requests, confirmed return, and undo separated |
| `nudge_sent`, `quick_guide_opened`, `quick_guide_completed` | Nudges, guide reach and explicit acknowledgement |
| `shortlist_opened`, `shortlist_saved`, `shortlist_sent_to_shopping` | Essentials shortlist adoption and explicit transfer |
| `workflow_failed` | Reported errors classified into fixed feature/operation/category values, independent of crash opt-in |

All events include platform, app version, build number, environment,
`analytics_schema_version=2`, and `update_id=null` (no misleading project ID).
Feature properties are fixed enums, booleans, aggregate count buckets `0`, `1_5`,
`6_10`, `11_plus`, category counts, and foreground duration seconds. Item-count
metadata is explicitly allowed; item text and other sensitive property keys are
filtered. These metadata-only events send no names, email addresses, content, household/account IDs, invite codes,
amounts, tokens, raw routes/query parameters, or free-form error text. The separately consented,
release-gated name event described below is an explicit content exception; it does not expand these events. PostHog SDK technical metadata still applies.

Session replay, automatic lifecycle capture, and feature-flag preloading are off.
Screen tracking is explicit and uses an allowlist. Auth/setup gates override the
underlying router path so setup is not mislabeled My Sweet. Consecutive duplicate
screen renders are ignored; revisiting a tab records another visit. Foreground
returns record another app open. Signup identity transfer does not count another
open. Time uses monotonic whole-second deltas every 30 seconds and on background,
with a best-effort SDK flush. Background/inactive/hidden-web-tab time is excluded.
An abrupt OS kill can lose the final partial interval; this is an estimate of
visible foreground use, not proof of interaction or exact session length.

## Interpretation limits

- First-action events mean first tracked action per account/device storage, not
  necessarily the first action ever. They are not emitted for declined users.
- Most local feature events describe accepted optimistic UI actions, not confirmed
  database transactions. Sync may fail later. This release does not rewrite sync.
- Household creation/join, chart proposal/application, nudge, and shortlist save
  events follow their successful server calls. Chart apply is deduplicated per
  chart in the current runtime, not across every device; the idempotent RPC does
  not return a distinct “newly applied” result.
- Chore checkoff -> undo -> checkoff legitimately records two completion actions
  and one undo. Do not treat gross event totals as unique chore inventory counts.
- Return requests, confirmed returns, and undo now have separate events. Expense
  repayments report partial/final status and final settlement. Repeated same-state
  local actions are ignored. Use schema version 2 to exclude older misleading
  borrowing/settlement records.
- Onboarding context survives route remounts in the same app runtime. A process
  restart labels resumed steps but may infer first/additional context from the
  restored route. Setup cancellation is an explicit action; killing the app is
  inferred from an unfinished funnel rather than a fabricated cancel event.
- OAuth success does not claim new-account creation, because OAuth callbacks do
  not reliably distinguish a new user from an existing account.
- Some catalog entries remain reserved, without emitters: chore reassignment,
  shopping-expense/IOU-specific creation, calendar export, performance buckets.
  `workflow_failed` covers reported runtime failures, not all possible API errors.

## Useful PostHog reports

Filter `environment=production`, exclude `connection-test`, and use
`analytics_schema_version=2` for the revised behavior.

1. Active devices/profiles: unique IDs performing `app_opened` by day/week.
2. Feature adoption: unique IDs by `screen_viewed.screen` and feature actions.
3. Engagement: sum `app_active_time.duration_seconds`. For per-user averages,
   divide summed seconds by unique IDs in the same period; averaging checkpoint
   event duration is not average session length.
4. Activation: consent -> successful email signup -> household -> first chore
   created/completed. Filter onboarding flow/context consistently and remember
   declines are absent, not failed conversions.
5. Shopping, borrowing, and expense action trends with undo/request/source split.
6. Setup step conversion and workflow failure rate by feature/build.

These are suggested reports; no dashboards or alerts are provisioned by this change.

## Diagnostics and checks

Sentry remains separately off unless enabled and a DSN is provided. It removes
request/message data, masks exception text, filters primitive extras, suppresses
console/network breadcrumbs, disables tracing, and rebinds the current opaque
identity after an account switch. Deferred errors carrying another account's ID
are dropped. Source-map upload still needs CI organization/project/auth configuration.

Required release values remain `EXPO_PUBLIC_APP_ENV`,
`EXPO_PUBLIC_POSTHOG_API_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, and optional
`EXPO_PUBLIC_SENTRY_DSN`. Keep vendor projects or environment filters separate.
Do not commit keys. Sentry production configuration is not verified by this task.

`pnpm --filter @workspace/mobile test` includes actual vendor-boundary stub tests,
a foreground lifecycle state machine, onboarding transitions, actual AppContext
action callback tests, and workflow-classification/privacy tests. They exercise
opt-out/default-off/re-consent, pre-auth identity adoption, stale auth callbacks,
account switches, duplicate actions, foreground-only timing, safe routes, and
sensitive-property filtering, without sending network events. Real delivery from
a released build still needs verification in PostHog after a separately authorized
release. Store-disclosure worksheets and the local privacy-page source describe
the expanded optional collection; this does not publish the website or stores.

## Production connection

Configured on 2026-11-07 in the EAS `production` environment for Expo project
`66fa0c25-5e31-481a-ae0a-0a057806cf27`:

- PostHog project: `719267` (US region).
- Dashboard: https://us.posthog.com/project/719267/home
- `EXPO_PUBLIC_POSTHOG_API_KEY`: saved as an EAS sensitive variable; do not commit its value.
- `EXPO_PUBLIC_POSTHOG_HOST`: `https://us.i.posthog.com`.
- `EXPO_PUBLIC_APP_ENV`: `production`.

A synthetic `analytics_connection_test` event with environment `connection-test`
was accepted and PostHog marked installation complete. Exclude that environment
from product reporting. No user content was used for this check. Setup uses the
free plan with frontend autocapture, heatmaps, web-vitals capture, and session
replay disabled.

Installed builds created before this configuration do not receive these values
retroactively. A separately authorized production build and release is required
before opted-in devices can send product events. Connecting the project does not
authorize a TestFlight release.

The consent boundary explicitly calls `optIn()` when a user enables product
analytics, clearing the SDK's persisted opt-out state from an earlier disable.
`pnpm --filter @workspace/mobile test:analytics` exercises consent and identity
behavior with local SDK/storage stubs and no network requests.

## Separate chore and item name sharing — prepared November 26, 2026

November 28 status supersedes the dated deployment paragraph below: the accurate
privacy/support/deletion pages are live on the existing Cloudflare site and were
rechecked through normal-TLS GETs. PostHog DPA/access/MFA/retention review is
complete; the synthetic erasure follow-up still returns two events. The
[activation package](name-sharing-preparation-2026-11-28.md) has the prepared
store answers, erasure procedure and device acceptance matrix. Collection stays
disabled; no build, environment activation, store publication or deployment was
performed. The older Sites failure is retained only as history.

This section supersedes the earlier blanket “no content” description **only** for the separately consented `item_name_added` event. Existing metadata events and Sentry retain their content filter. Base analytics notice `2026-11-08` remains unchanged because its scope has not expanded. The additional name notice is `2026-11-26`.

**Not live:** `EXPO_PUBLIC_ITEM_NAME_ANALYTICS_ENABLED` defaults to false and was not enabled in EAS/production. Existing website source is updated locally, but Sites source credentials still return `project_not_found`. Do not enable the flag or release collection until that policy is published, App Store privacy purposes are reconciled and the owner authorizes the native release. No website, store, vendor configuration or TestFlight release was changed.

- Preferences add `itemNamesEnabled=false` and `itemNamesNoticeVersion=null`. Existing users and the signup checkbox never inherit this new opt-in. Settings offers **Share chore and item names** only in an enabled build and requires current Product analytics consent. Names can still reveal personal/sensitive details, which the setting explicitly explains.
- Product opt-out clears name consent. Product re-enable does not revive it. Revocation advances the existing consent revision immediately, blocking prepared delayed callbacks before storage completes. Account changes, sign-out, failed preference writes and outdated name notices prevent capture.
- `prepareItemNameAnalytics` is the single explicit content exception at the existing vendor boundary. It accepts only fixed entry kind/source enums and a list of labels, never a whole record. Its one-shot callback binds both action-time consent and account/revision, so a delayed save cannot backfill a previously unconsented action.
- Event: `item_name_added`; fields: `content_kind` (`chore`, `expense`, `shopping`), `entry_source` (`manual`, `custom`, `random`, `essentials`, `shopping`), `content_label`, `name_notice_version`, and existing technical base metadata. The existing random analytics ID applies; no record or household identifiers are added. Base schema version remains 2 for unchanged metadata events; distinguish this new event by its own name/notice version.
- Coverage: newly accepted manual chores, newly added custom planner/setup chores, confirmed Random Task creates, manual shopping creates, confirmed newly selected Essentials transfers, and confirmed expense creates. Shopping-derived expenses include only selected shopping items with `addedBy` matching the current actor, not the list title or peer-authored entries. Realtime loads, chart regeneration from shared tasks, edits, checkoffs, restored data and imported Google events/tasks do not emit name events.
- Labels are whitespace-normalized, deduplicated within an action, limited to 120 characters and at most 50 per action. Empty/overlong names, obvious email/URL/long-digit/secret patterns are skipped. This is a size/minimization guard, **not reliable anonymization**. Free text may still reveal names or sensitive information. Some accepted local chore/shopping/custom actions are optimistic and may subsequently fail server sync; this measures actions, not a complete inventory or confirmed purchase history.
- Expense, Random Task and Essentials reports wait for their successful save path. Retried creates can still appear more than once across independent invocations/devices; no record IDs are sent for deduplication. Already-collected events are not automatically erased by opt-out. Provider-side access, retention, queued delivery, backups and deletion must be handled according to actual provider settings and the privacy policy; no unverified retention promise is made.

Useful report: filter `event=item_name_added`, `environment=production`, then break down by `content_kind`, `entry_source` and `content_label`. Results cover only separately opted-in, supported new actions, not all users or all saved records. No dashboard was created, no real names were sent for testing, and no historical backfill was run.
