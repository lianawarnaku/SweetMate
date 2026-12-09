# Google Play Data safety worksheet

Verify every answer against the production build and Google Play’s current
definitions before submitting.

| Data category | Collected | Shared | Optional | Purpose |
| --- | --- | --- | --- | --- |
| Personal info: email, user ID, name | Yes | Service providers | No for account | Account management, app functionality |
| Photos | Yes when selected | Storage provider | Yes | App functionality |
| User-generated content | Yes | Household members and service providers | Feature-dependent | App functionality |
| App interactions | Yes when analytics enabled | PostHog processor | Yes | Analytics |
| Crash logs and diagnostics | Current production Sentry configuration is inactive: no DSN verified November 28. Reconcile the actual Android build before declaring collection. | Sentry only if later configured | Yes if enabled | App functionality |
| Device or other identifiers | Opaque app identifier when enabled | PostHog/Sentry processors | Yes | Analytics, diagnostics |
| Location | No GPS collection. New PostHog geographic values are cleared server-side and GeoIP is disabled; existing history retained. App-side safeguards await an authorized release. Other providers’ operational logs still require review. | No new location analytics intended | N/A | Reconcile with the actual production build and vendor configuration before submitting |

Data is encrypted in transit. Users can request account deletion in the app.
Confirm retention periods, backup deletion, provider regions, and whether each
processor is treated as “shared” under Google’s service-provider rules.


## Prepared on-device receipt scanner — December 9

The Android native module uses bundled ML Kit Latin text recognition 16.0.1 and
Play-services document scanner 16.0.0. Receipt images/text are processed on-device;
reviewed merchant/date/total and subtotal notes become ordinary expense fields only after confirmation
and IOU submission. App-owned temporary images are discarded after use; no receipt
attachment upload is implemented. Camera fallback requests camera permission only
on explicit scanning; system photo selection does not request broad library access.

ML Kit's diagnostic/usage collection is independent of SweetMate's optional PostHog
and Sentry switches. Reconcile device/app information, installation identifiers and
performance/diagnostic categories against the final Android build and Google's
[SDK disclosure](https://developers.google.com/ml-kit/android-data-disclosure) before
Google Play submission. Do not claim that the Android scanner sends no data at all
or that SweetMate's analytics opt-out disables ML Kit diagnostics. No Google Play
form or native release has been submitted for this implementation.
