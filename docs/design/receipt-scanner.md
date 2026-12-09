# On-device receipt scanning

Implemented for iOS and Android source, December 9, 2026. No paid receipt API,
backend OCR endpoint, image upload, receipt attachment schema or per-scan billing.

## Flow

New/Edit IOU (where the amount is editable) → Scan receipt or Choose photo →
Review receipt → correct merchant, date and total → Use receipt details →
finish payer/participants/equal or custom split → Send IOU.

Recognition never submits an expense. Confirmed merchant, date and total replace the corresponding draft values.
Detected subtotal lines are editable in review and appended to existing notes
without repeating identical lines already present. Payer, participants, custom
allocation mode/values and category are retained. Changed totals still pass ordinary allocation
validation; custom amounts must sum correctly before saving. Shopping-linked totals
and expenses with repayments cannot be overwritten through a receipt scan.
The receipt flow is the shared expense editor, including Shopping draft handoffs.
Capture/review hides the normal fields and Send footer until canceled or confirmed.
Errors/cancellation restore manual entry without changing the draft. Scans are scoped
to the signed-in account, household and draft so late results cannot populate another.

## Native integration

`modules/receipt-scanner` is an Expo local module discovered by Expo autolinking for
both platforms. No Expo Go support; an updated native binary is required.

- iOS: VisionKit document camera, single-page capture; Vision accurate OCR using
  ImageIO thumbnails (up to 2400px, EXIF orientation transformed). Existing system
  photo picker imports JPEG/PNG/other system-supported photo formats. Camera access
  is requested only after Scan; no full-library permission request is made by this flow.
- Android: Google Play-services document scanner 16.0.0 (one page, JPEG), with
  Expo image-picker camera fallback if scanner components/Play services are
  unavailable. Google scanner components may need a first-use download. OCR uses
  bundled ML Kit Latin text recognition 16.0.1, not a cloud OCR API. Photo import
  and fallback OCR do not require the document scanner to be available.
- Existing camera/photo permission strings now explain receipts. Microphone is
  disabled for image-picker; no audio recording is used. No new calendar permissions.

Images/OCR text are not sent to SweetMate's backend. Raw OCR is transient. Reviewed
fields become ordinary expense content only upon normal IOU submission and follow
its existing household access and analytics consent rules. App-owned cache copies
are deleted on review completion, cancel, handled error or scope unmount. Original
library photos are not deleted. Interrupted app/SDK caches can remain until later
cleanup; native scan cache copies older than a day are pruned on a subsequent scan.
Android ML Kit technical diagnostics are independent of the app's optional analytics
switches, as disclosed in the UI, published policy, and Google Play worksheet.

## Extraction scope and safeguards

Merchant, date, total and subtotal notes; individual purchased items and receipt attachments are
not implemented. No claim of universal receipt accuracy. Parsing rejoins OCR columns,
prefers explicitly labeled totals rather than the largest number, excludes subtotal,
tax/tender/change/savings, rejects negative/refund totals, warns on multiple totals,
and leaves totals blank for detected foreign currencies. Dollars are the current
expense unit; no exchange-rate service is used. Missing/ambiguous fields require
review. Numeric ambiguous dates assume month/day with a warning. Leap days and
invalid dates use existing financial-date validation. English/Latin receipt labels
are the initial extraction target; unrecognized labels can be entered manually.

## Validation and remaining native QA

Workspace typecheck and mobile test programs cover parsing, visual OCR line joins,
review validation, explicit confirmation, cancellation, permission failure, Android
camera fallback, unsupported builds/web, cache-only deletion, late result isolation,
financial locks and actual expense callback preservation of sharing/split terms.
Web export succeeds and can show the entry points/manual form, not native scanning.
Expo resolves the module on both Apple and Android. Swift syntax parsing succeeds.

This environment has Command Line Tools but no full Xcode/iOS SDK or Android SDK/
Gradle toolchain; native compilation and camera behavior are NOT verified. No EAS,
TestFlight, Google Play, or other native release build was started. Required next
native QA in explicitly requested builds:

1. Compile both modules with the project's SDK 57/RN toolchain.
2. iPhone scan/crop/save, camera denial, cancel, gallery HEIC/JPEG, rotated photos,
   one-page guidance and readability on light/faded receipts.
3. Android Google scanner first-use setup/offline, cancellation, devices without
   Google scanner support falling back to camera, gallery import, rotated JPEGs.
4. Review/edit all fields; confirm and verify original custom shares remain, total
   mismatches block saving, and returning to Equal recalculates as expected.
5. Save an ordinary and Shopping-derived IOU; reopen/edit and verify durable values.
6. Confirm paid/Shopping-linked locked totals do not offer receipt overwrite.
7. Close/switch account/draft during recognition; ensure no stale data appears and
   app-owned files are removed without changing original photos.
8. Confirm Google Play Data safety answers against the final linked SDKs before
   Android distribution. No store form answers have been changed automatically.

## Privacy publication

Published the receipt disclosure to https://sweetmate.info/privacy on December 9,
2026 using the existing Cloudflare Pages project. The preview at
https://receipt-privacy-dec9.sweetmate-website.pages.dev passed the published-page
checker before the identical static ZIP was uploaded to production. Production
content, security headers, confirmation asset and real 404 passed verification;
Cloudflare shows the existing custom domain Active with SSL enabled. Website
HTML tests: 12 passed; static export tests: 9 passed. No DNS or paid plan changes.
