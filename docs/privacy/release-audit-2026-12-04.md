# Release privacy audit — December 4, 2026

Reviewed SweetMate 1.0.0 (63), source e5bac10627af97bff10efe4994ba5cb0d7717432.

## Completed

- Published the corrected twelve Apple App Privacy data types/purposes. Full
  rationale and exact answers: [current worksheet](app-store-privacy-worksheet.md).
- Kept financial amounts/debts/repayments under Other Financial Info for App
  Functionality. Added Purchases, Performance Data and Other Diagnostic Data;
  added Analytics to Other User Content for separately consented new labels.
  All are conservatively linked, none used for tracking. Google imported content
  stays excluded from analytics. Crash Data remains undeclared for inactive Sentry.
- Corrected Apple's newly added Analytics linkage for Other User Content and
  verified the final preview has no erroneous unlinked-content section.
- Filled and saved the previously blank iOS version Support URL with
  https://sweetmate.info/support. No review submission or app release performed.
- Published privacy and deletion-page corrections through existing Cloudflare
  Pages project sweetmate-website (Free). No DNS/plan/auth changes.
  Preview deployment 7ff14bfd-3a59-4f52-adfc-2518b76fcc43; production
  2502a0bf-6cea-426a-81e0-e824e2eb2d33. Previous production
  48ed2669-ac7d-49b8-8201-259c468f9c98 remains available for rollback.
- Policy dated December 4 covers private personal tasks, bathroom/day preferences,
  debts/offsets, local iOS chore notifications, automatic expense/borrow reminders,
  snoozes, reminder metadata and bucketed performance telemetry. Removed stale
  quiet-hours and roommate-nudge-only wording. Google scopes/Limited Use retained.
- Rechecked public support contact and deletion instructions; updated shared
  record retention and private task/reminder deletion descriptions.
- Consent/name-sharing suite passed using local synthetic mocks and no network.
  Production EAS variable names were checked without printing values: PostHog
  configured; no Sentry DSN. Signed build provenance was already verified at release.
- Website build and 19 rendered/export tests passed. Preview and production HTTP
  checks passed for home/privacy/support/deletion/auth-confirm/script and true404:
  exact assets (or equivalent after Cloudflare email protection), CSP/referrer/auth
  cache headers and normal TLS validation. No email was sent by these checks.
- PostHog retention read fresh: default/plan 12 months; GeoIP transformation off;
  incoming location-redaction filter on. Existing historical analytics preserved.

## Remaining before privacy sign-off

1. **Vendor erasure proof:** exact read-only query still returns both original
   November 28 synthetic events. Profile removal previously succeeded, but live
   event purge and backup expiry/restoration behavior are unverified. The prior
   pending queue status was not re-read today. No new deletion issued or ID reused.
   Escalate the existing request through the provider's authenticated support/help
   route, with original timestamp 2026-11-28T15:42:27.220120Z, project719267 and
   synthetic person UUID2c45dc87-71d7-5c74-989d-781a7419c509. Ask for request status,
   event/alias coverage, backup expiry and restoration safeguards. No external
   support communication has been sent on the owner's behalf.
2. **iPhone build63:** verify defaults off, ordinary analytics opt-in does not
   enable names, separate name notice is required, disabling Product analytics
   clears name consent, and sign-out/account switch do not inherit consent.
   Validate native delivery/queue behavior with dummy data before claiming purge
   after opt-out. Existing local mocks do not establish actual SDK queue behavior.
3. **Provider retention detail:** document exact Supabase/Expo/Cloudflare technical
   log and backup durations, plus access/processor review. Current public language
   correctly leaves these to provider processes; no unsupported exact duration was
   invented. Previous MFA/DPA/access checks are historical, not freshly re-certified.
4. App Store submission preparation still has the old selected build46 and stale
   review notes/demo credentials. This privacy task did not replace the review build
   or submit the app. Google branding/Calendar/Tasks verification remains separate.

Evidence: /Users/lianawarnakulasooriya/Downloads/SweetMate-release-evidence/2026-12-04-privacy
(screenshots, preview/production HTTP checks and exact synthetic vendor follow-up).
No real-user telemetry payloads were inspected. No permanent deletion, purchases,
new credentials, new native build or App Store submission occurred in this audit.

Sources: [Apple privacy definitions](https://developer.apple.com/app-store/app-privacy-details/),
[PostHog retention](https://posthog.com/docs/data/events-retention),
[PostHog asynchronous deletion](https://posthog.com/docs/privacy/data-storage#data-deletion).
