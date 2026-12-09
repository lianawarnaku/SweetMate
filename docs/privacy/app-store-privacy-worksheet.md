# Apple App Privacy — build 63

Updated December 4, 2026. Reconciled against release source
`e5bac10627af97bff10efe4994ba5cb0d7717432`, the signed 1.0.0 (63) archive,
EAS production variable names, current PostHog retention/transformation metadata,
and the authenticated App Store Connect form for app 6794171916.
The changes below were **published in App Store Connect**, independently of an
app review submission or App Store release. No new native build was started.

| Apple data type | Declared purposes | Linked | Tracking | Release evidence |
| --- | --- | --- | --- | --- |
| Name | App Functionality | Yes | No | Display name and optional Google sign-in profile |
| Email Address | App Functionality | Yes | No | Authentication and optional support contact |
| Other Financial Info | App Functionality | Yes | No | Shared expense amounts, debts, repayments and reciprocal offsets; no transfer of money |
| Photos or Videos | App Functionality | Yes | No | Optional profile image |
| Customer Support | App Functionality | Yes | No | Account-linked feedback and support messages |
| Other User Content | App Functionality, Analytics | Yes | No | Shared content, private personal tasks and private Google imports; only eligible newly added chore/item/expense labels reach analytics with separate consent |
| User ID | App Functionality, Analytics | Yes | No | Account IDs; account/device-scoped random analytics identity |
| Device ID | App Functionality, Analytics | Yes | No | Device registration/push identifiers and SDK identifiers; no advertising ID use |
| Purchase History (Purchases) | App Functionality, Analytics | Yes | No | Expense purchase records and shopping/purchase tendencies; eligible labels only for analytics. Shopping intentions are not proof of purchase |
| Product Interaction | Analytics | Yes | No | Optional opens, screen visits, active time and categorical feature actions |
| Performance Data | App Functionality, Analytics | Yes | No | Optional bucketed launch, screen-ready, hydration and synchronization timings |
| Other Diagnostic Data | App Functionality, Analytics | Yes | No | Optional coarse workflow failure category and affected operation; technical service/security processing |

Twelve data types are declared. Purchase History, Performance Data and Other
Diagnostic Data were added; Other User Content gained Analytics. Existing
functionality declarations were preserved. Apple initially left the added
content purpose unlinked; explicitly corrected and checked the final preview:
all declared data is linked, with no “Data Not Linked to You” or tracking section.

Precise/Coarse Location remain unselected. The current source has no GPS
permission/collection, imports no Google event locations, and manual availability
is not a physical-presence signal. PostHog GeoIP remains disabled and the incoming
location filter remains enabled. Historical analytics have not been purged.
Payment Info, Credit Info, Contacts/address-book access and advertising collection
are not introduced by the reviewed features. Arbitrary free text can contain
sensitive details; neither pseudonyms nor filtering guarantee anonymity.

Sentry crash reporting is inactive: production variable metadata and the build
log contain no `EXPO_PUBLIC_SENTRY_DSN`. Prepared SDK code alone does not establish
active Crash Data collection. Performance and coarse failure telemetry go to
PostHog under Product analytics consent and therefore are declared regardless of
Sentry. Reassess if a DSN or another crash collector is enabled.

## Consent and deletion checks

- Product analytics and crash reporting default off; signup can opt into those
  two, never name sharing. Preferences are separate per account/device.
- Build 63 makes name sharing available, but it remains initially off and requires
  Product analytics plus agreement to the current separate notice.
- Local executed tests passed: separate consent, release gate, all supported name
  sources and payload allowlist, no backfill, account/revision guards and opt-out.
  No real-user events were sampled and no test events were sent for this review.
- Google titles/credentials and copied peers' item labels stay excluded from name
  analytics. Expense amounts, balances and repayment details are excluded from
  analytics payloads.
- Personal tasks and reminder settings/snoozes/deliveries reference auth users with
  `ON DELETE CASCADE`. Shared financial/borrowing history retains a household-specific
  Deleted member identity; exported Google copies remain at Google.
- Account deletion queues the current device's analytics identifier for a separate
  vendor-erasure process. It does not synchronously erase every device's telemetry.
  Additional/unlinked device identities need reconciliation through support.
- Physical iPhone verification of SDK queue handling after opt-out remains a
  release checklist item; source/mock tests do not prove native queue purge.

## Vendor follow-up remains open

December 4 read-only exact-ID check: the November 28 disposable synthetic
identity still has **two original events queryable** in its original bounded
November 28–30 UTC window. The prior profile removal is not proof of event or
backup purge. No deletion was repeated, no identity reused, and no real history
changed. The provider's current deletion docs describe asynchronous processing;
no completion deadline or purge success is asserted.

Current retention metadata: default/plan period 12 months; project/organization
overrides null, next monthly cleanup January 3, 2027; no project-specific deletion
scheduled, first-pass metadata April 3, 2027. Query restriction fields are null.
A one-year policy followed by scheduled cleanup is not a guarantee of immediate
physical erasure at day 365. Person profiles persist until deleted. Backup expiry,
restoration safeguards and exact vendor-erasure completion still require evidence.

Public privacy/deletion source was updated for private tasks, debts/offsets,
local chore notifications, automatic outstanding reminders, snoozes and coarse
performance telemetry. Quiet-hours and roommate-nudge-only claims were removed.
Support still offers a working public contact/deletion route. Website publication
and final evidence are recorded in the companion release audit.

Sources: [Apple data definitions and linked-data guidance](https://developer.apple.com/app-store/app-privacy-details/),
[PostHog retention](https://posthog.com/docs/data/events-retention),
[PostHog storage and deletion](https://posthog.com/docs/privacy/data-storage#data-deletion).


## December 9 prepared Apple Calendar connector

Source includes optional device-based, import-only EventKit calendar access.
Selected event titles, dates/times, identifiers and SweetMate checkmarks stay in
local AsyncStorage, scoped to the account and household. No Apple Calendar OAuth
tokens or Apple ID passwords are collected. Imported content is not sent to the
backend or name analytics; widgets receive aggregate counts on the same device.
Under Apple's on-device-only guidance, these local imports do not add a collected
data type to the App Store privacy label. Reassess if server sync, analytics,
attachments or support exports later transmit calendar data off-device.
This is a prepared-source assessment, not a change published to App Store Connect
or proof of native verification. The connector needs a future requested phone
build. Public policy wording distinguishes versions that offer the connector.

December 9 policy publication: updated `/privacy` and `/delete-account` on the
existing Cloudflare Pages project `sweetmate-website`, first via the
`privacy-apple-dec9` preview, then production using the exact same 26-file static
ZIP. Public content and security-header checks passed for both environments;
production email obfuscation was accounted for. `sweetmate.info` remains Active
with SSL enabled. No DNS, auth provider, Google verification, App Store Connect,
paid service, or native release settings were changed. Website rendered HTML
checks: 11 passed; static export checks: 9 passed. Workspace typecheck and all
159 mobile test programs passed, including per-account Apple cache deletion.
The native cache-cleanup correction is prepared for the next requested phone build.


## Prepared iOS receipt scanning — December 9

Vision/VisionKit recognize user-selected receipt images locally. Temporary images
and raw OCR text are not uploaded; reviewed merchant/date/total and subtotal notes use the existing
expense submission and consent paths. Camera/photo purpose strings include receipt
scanning. No new collected data type is introduced by local OCR alone. Existing
expense/optional-name analytics declarations still apply to confirmed saved fields.
Native compilation and physical-device camera/cleanup tests remain required before
release; no App Store Connect change or TestFlight build was started.
