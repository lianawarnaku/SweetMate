# Chore and item name analytics: prepared activation package

## Latest owner decision — November 28 follow-up

The owner selected name analytics for the next release. Local EAS preview and
production profiles now explicitly set `EXPO_PUBLIC_ITEM_NAME_ANALYTICS_ENABLED=true`.
This makes the separately consented option available in a future authorized
candidate; it does not opt anyone in. Runtime absence/false still fails closed,
and existing accounts, signup consent and Product analytics alone never enable
name capture. No historical backfill is authorized.

Local privacy-policy wording now explicitly states that accepting the policy is
not name-sharing consent and users can use SweetMate without sharing names.
The existing detailed collection, exclusions, opt-out, retention and erasure text
remains. No website deployment, remote EAS environment change, native build,
distribution, App Store Connect preparation or submission was performed.
The earlier default-off *release availability* decision below is superseded;
default-off *user consent* remains required. Device/network acceptance and
eventual store disclosure alignment remain unresolved release gates. App Store
Connect work is excluded from the owner's current scope.

Prepared November 28, 2026 on canonical `main`, baseline `ddbacfc`.
Owner request: finish preparation, **no new build or release**. Collection remains
disabled. No EAS environment, vendor configuration, store metadata, website or
distribution setting was changed. This document supersedes stale open tasks in
the November 26 name-sharing report; it does not activate the feature.

## Scope ready in source

Separate, initially off **Share chore and item names** in Settings → Privacy &
Diagnostics requires Product analytics and name notice `2026-11-26`. Existing
consent and signup consent do not enable it. Product opt-out clears name consent.
Account/revision guards prevent delayed saves from inheriting another person's
consent. No historical backfill is planned.

Eligible new actions: manual/custom/random chores, manual shopping items,
selected Essentials transfers, manual expense titles and the current actor's own
shopping items in shopping-derived expenses. Names from Google imports, edits,
completion, reloaded records and automatically copied peer items stay excluded.
These events measure supported actions, not a complete inventory or purchases.

Event `item_name_added` includes only `content_kind`, `entry_source`,
`content_label`, `name_notice_version` and existing technical base fields. PostHog
also associates SDK identity/event metadata. No app record/household ID, email,
expense amount, balance, payment, note, description or Google content is added.
Maximum 50 unique normalized labels per action, each at most 120 characters.
Pattern filters are minimization, not reliable anonymization. No sensitive-data
exemption is claimed for arbitrary free text.

## Exact App Store disclosure draft — not saved or published

Review against the future enabled candidate before entering these answers in App
Store Connect app `6794171916`. Preserve existing functional collection and all
unrelated answers. The following are additive purposes, not a replacement for
the whole app's App Privacy form:

| Data type | Future purposes | Linked to user | Used for tracking |
| --- | --- | --- | --- |
| Other User Content | App Functionality; Analytics for separately shared new chore/item/expense names | Yes | No |
| Purchase History | App Functionality; Analytics for eligible expense/purchase titles and shopping tendencies | Yes | No |
| User ID | App Functionality for account identity; Analytics for the random per-account/per-device analytics identifier | Yes | No |
| Product Interaction | Analytics for opted-in usage events | Yes | No |

Purchase History includes purchase tendencies under Apple's definition, so a
shopping intention need not be falsely described as an actual transaction.
Random IDs and free text do not establish deidentification. Do not claim the
optional Product Improvement Program exception: its no-identity-linkage criterion
has not been established here. No advertising, broker sharing or cross-company
ad tracking is introduced by this feature. No Analytics purpose is added to
Other Financial Info: amounts, debts and repayments remain outside name events.
The worksheet is a conservative classification of this app's planned behavior,
not evidence that Apple has approved it.

Existing platform/build diagnostics and device-identifier declarations must still
be reconciled independently with the accepted candidate; Sentry stays inactive.
Do not publish a future-data label while collection remains disabled without the
owner's release instruction. Source: [Apple definitions and linked-data guidance](https://developer.apple.com/app-store/app-privacy-details/),
reviewed November 28. Apple permits privacy-answer changes separately from an app
update; the owner's no-publication boundary still applies.

## Vendor and erasure evidence

The November 28 review already verified PostHog US/Free, one-year event retention,
one owner with MFA, Signed corrected DPA, no replay/autocapture/outbound exports,
IP discarding and location protections. These completed tasks are not requests
to reconnect the provider, sign again or purchase a plan.

Read-only follow-up through the connected PostHog plugin returned **2 remaining
synthetic events** for the exact previously approved audit distinct ID, within
`2026-11-28 00:00:00` to `2026-11-30 00:00:00` UTC. The target and original
receipt are in `vendor-review-2026-11-28/erasure-test-result.json`. No repeat
deletion was issued and no real content was retrieved. Person 404 remains prior
evidence; physical event/storage/backup erasure is **not verified**. Do not mark
this gate complete based on a profile disappearance or API acceptance.

At 11:38 AM Eastern November 28, authenticated deletion-status read-back showed
the exact synthetic person's request was created at 10:42 AM Eastern, still
`pending`, with `delete_verified_at=null`. Both original events were ingested at
1:02 AM Eastern, before that request, and still match its person UUID. PostHog's
[batch timing documentation](https://posthog.com/docs/privacy/data-storage#asynchronous-data-deletion)
says Cloud event deletion uses weekend/non-peak batches with a two-day request
cutoff. This roughly 56-minute-old Saturday request is consistent with batching
delay; no exact execution date or worker-health conclusion is available. Keep the
existing request pending without reusing the ID or issuing another deletion.
See `vendor-review-2026-11-28/deletion-progress.json` for sanitized evidence.

See [the erasure operations runbook](name-sharing-erasure-runbook.md). Current
[PostHog deletion documentation](https://posthog.com/docs/privacy/data-storage#data-deletion)
was reviewed through the connector's docs search. Do not invent a purge deadline
or claim that live query absence proves backup deletion.

## Activation sequence retained for a later explicit release

1. Resolve the synthetic purge follow-up and rehearse the private support procedure
   without using or deleting real user data. Retain the actual provider result.
2. Review and apply the store draft to the intended enabled candidate under a
   separate publication instruction; verify live privacy/support/deletion wording.
3. Only for an explicitly authorized candidate, set
   `EXPO_PUBLIC_ITEM_NAME_ANALYTICS_ENABLED=true`. This Expo public variable is
   compiled into the client; do not set it in production now. Do not change the
   base consent version, Sentry configuration, OAuth scopes or other telemetry.
4. Obtain explicit build/distribution authorization. Keep the old build unchanged.
5. On that candidate, use disposable names/accounts for network acceptance below.
   Do not enable collection for real users until those checks are accepted.

## Device/network acceptance prepared, not executed

Record device/OS, source SHA, version/build, environment, effective flag and initial
saved consent. Use dedicated dummy profiles. Never screen-record passwords/tokens.

| Case | Expected result |
| --- | --- |
| Flag off, or fresh install without consent | No name option/capture with flag off; no name events before consent |
| Product consent alone/signup checkbox | No name event; separate choice remains off |
| Name opt-in, each supported create action | Only eligible dummy labels appear with the correct kind/source |
| Mixed-author shopping-to-expense | Only actor-authored selected items; no list title or peer names |
| Google import, edit, checkoff, load/relaunch | No new name event from these paths |
| Failed confirmed expense/random/Essentials save | No name report; optimistic local actions are documented separately |
| Name opt-out; delayed save acknowledgement | No new name event from the action after revocation |
| Product off then on | Name choice remains off |
| Signout/account switch during save | No late capture or consent inherited by the next account |
| Reopen with saved choice | Restore only that account/device's persisted consent or opt-out |
| Offline capture then opt-out/reconnect/reopen | Inspect actual SDK queue delivery; record whether pre-opt-out events can still arrive; never promise retroactive cancellation |
| Disposable erasure | Follow runbook; separate request acceptance, profile removal, live event absence and backup limits |

Local SDK-stub tests cannot establish native storage, network delivery, vendor
transformation or queue-purge behavior. No staging/native candidate was built and
no synthetic name events were sent to production during this preparation.

## Verification completed for this preparation

- Workspace typechecks passed; all **117/117** mobile test programs passed.
- Added enabled-branch SDK-stub coverage for all seven supported kind/source
  combinations, an exact application payload-field allowlist, 50-label and
  120-character bounds, signout invalidation and persisted consent/opt-out reload.
  Existing tests cover separate consent, failed persistence, stale notices,
  no backfill, account/revision guards and peer-author exclusion.
- Normal-TLS public GETs passed for privacy, support and account-deletion pages;
  the expected name-sharing/access/deletion and opt-out wording was present.
  The web reader could not fetch those URLs and Python's local certificate store
  failed validation; system curl succeeded without disabling certificate checks.
- The original synthetic erasure record is unchanged. Sanitized follow-up evidence
  is in `vendor-review-2026-11-28/name-preparation-follow-up.json`.
- `git diff --check` passed. Existing uncommitted edits and local/private evidence
  were preserved. No new build/export, upload, deployment, store save/publication,
  production flag change, purchase, deletion or external message was performed.
