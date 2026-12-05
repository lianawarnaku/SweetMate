# SweetMate: remaining steps to public release

December 5 refresh: see [fresh preflight results](launch-preflight-2026-12-05.md)
and [the exact owner handoff](owner-launch-handoff-2026-12-05.md). The evidence
below remains the December 4 execution record; the new report includes fresh
service, binary, Apple, Google, website and vendor checks plus the inactive-guard
and account-recovery prerequisites.

Status checked December 4, 2026 (New York). This is the current checklist; earlier dated release notes are historical. The app has **not** been submitted for App Review or publicly released.

## Completed on our end

- App Store version 1.0 now selects **1.0.0 (63)** rather than build 46. Existing TestFlight build 63 is valid. Manual release remains selected, so approval will not automatically publish the app.
- Verified the existing Apple reviewer login against production. It opens a fictional two-person household with three sample chores. Added one fictional shared-groceries expense. Reused the existing credentials in Apple's private review fields; updated review notes, description and support links.
- Deployed migration `202612050005_expense_version_conflict.sql`. Production now has 80 migrations. Stale expense edits return a controlled HTTP 409 instead of triggering database retries that can tie up connections and cause unrelated save warnings. A live test returned 409/PT409 in 340 ms and preserved the saved expense.
- Fresh full database backup and isolated restore passed: 110 tables and 131 foreign keys. Migration rehearsal and expense conflict/guest/net-settlement SQL checks passed. Production transaction verified all 59 public table contents and function permissions unchanged. Existing write controls remain open.
- Previous six-persona regression passed 150 app tests, 21 SQL checks, 48 authenticated API checks and 44 browser checks plus refreshes for all six personas. These are not physical iPhone results. See `docs/qa/six-persona-regression-2026-12-04.md`.
- Prior release work published the corrected privacy/support/deletion pages and Apple privacy answers. Weekly reminder service is deployed; eligibility is weekly, the worker runs every 15 minutes, respects daytime/consent/snooze and gives existing items a seven-day launch grace period. No real push delivery has been claimed.
- Patched compatible vulnerable build dependencies and refreshed both lockfiles. Final audit has no critical/high findings: workspace has 4 moderate and 3 low; website has 9 low. Remaining moderate findings involve transitive tooling requiring separate major-version compatibility work. Build 63 predates these source dependency patches; no new native build was started.

A final rerun exposed a test-only UTC/local-date mismatch after midnight UTC. The calendar screen harness now uses the real `localDateKey` and `scheduleDateKey` helpers instead of UTC-string mocks. The screen regression passes in New York and UTC; app behavior was unchanged. Final workspace typecheck, all 150 mobile test programs, static website build and all 19 website checks pass.

## 1. Test build 63 on your iPhone

Open TestFlight, update SweetMate and confirm **1.0.0 (63)**. Keep your existing data. Use a disposable household/account for destructive tests.

| Action | Passing result |
| --- | --- |
| Sign up, sign out/in with email, Apple and Google; accept an invite; switch households | Correct account and household; no other household's private data |
| Add/edit a chore and expense; refresh, force-close and reopen | Changes persist; no flashing save warning |
| Turn on airplane mode, add/edit a test item, reconnect and reopen | Change saves once, or a clear actionable conflict appears; no duplicates or silent loss |
| Change bathroom users and Always me/Never me; check chart and next month's calendar | Eligible assignments, effort and future turns match the choices |
| Leave a daily chore incomplete across local midnight | New day's occurrence is fresh; yesterday's overdue status does not label today's occurrence late |
| Record partial/full payments and reciprocal debts | Correct remaining/net amount; payment sheet closes; fully paid expenses move to History |
| Mark a borrowed item returned; snooze an outstanding item | Returned item stops reminders; snooze lasts one week |
| Enable reminders, lock phone and receive a genuine test notification | Notification arrives, opens the exact item; opt-out stops future delivery |
| Try large text and each keyboard/input sheet | Text/buttons remain readable and reachable |
| Delete a disposable account, including an Apple-linked one | Account and private data disappear; retained shared records show Deleted member; ownership transfers if needed |

Report failures with build, screen, action, expected result and screenshot. Do not send passwords. Phone-only push, native authentication, background/offline recovery and deletion must pass before release; personas cannot prove these.

## 2. Capture real App Store screenshots

There are currently **no uploaded App Store screenshots**. Use the actual iPhone app with fictional data. Suggested five screens: My Sweet schedule, household chore chart/Why this split, expenses/net settlement, shopping, borrowing. Hide real names, emails, invite codes and financial data. Send original full-resolution screenshots, without cropping/resizing; device dimensions determine which Apple screenshot set they fit. We can arrange and upload them after receiving them. Browser previews are not substitutes for native release screenshots. Confirm Apple's currently required device sets in the upload page.

## 3. Record Google's real flow

Google's audience is already In production, but branding and sensitive permission verification remain unfinished. Rechecking the current logo still returned: “Your logo does not uniquely identify your brand and identity.” A truthful manual-review explanation and scope justification are drafted; neither has been submitted. Google disables saving the scope justification until a demonstration YouTube URL is supplied.

1. Use the separate dummy Google account you identified. Create a fictional calendar event (for example “Demo study session”) and a Google Tasks item (for example “Demo reading”). If your SweetMate login uses Google, use the same identity when connecting Calendar/Tasks.
2. Start iPhone screen recording before opening the Google connection flow in SweetMate Settings. Do not record a password, OTP or unrelated personal information.
3. Show Google's actual consent screen, requested permissions and the current unverified-app screen. Google explicitly expects that warning to appear in the verification video. You must handle your own account consent; do not grant access to an app you do not recognize.
4. Complete connection, select the dummy calendar and Tasks list, and show both imported items in SweetMate. Show titles remaining private and optional roommate sharing exposing only Busy/end time.
5. Export one dummy chore to your primary Google calendar; show the resulting all-day Google event. Show Google Tasks completion/additional task time does not write back to Google.
6. Upload an **Unlisted YouTube video** that reviewers can watch without signing in. Send its URL. We can finish entering the justifications and prepare the submission. Google requests coverage of every OAuth client assigned to the project; review/retire unused legacy clients and the legacy broad calendar.events declaration after build 63 acceptance, rather than claiming the video covers unused flows.
7. After verification, test a separate account outside the original test-user list and confirm the warning is gone and reconnect persists.

The six personas can illustrate household features; they cannot substitute for genuine Google consent or provider data. Draft text is preserved locally under `Downloads/SweetMate-release-evidence/2026-12-04-release-preparation/` in `google-scopes-draft.txt` and `google-appeal-draft.txt`. These files are drafts, not evidence of provider approval.

## 4. Close the analytics deletion follow-up

A synthetic PostHog erasure requested November 28 still had two synthetic events at the latest check. Do not claim deletion is proven. Resolve vendor erasure/retention and rerun the exact synthetic-only check. No real-user analytics export is needed. No vendor message was sent. Current audit and narrowly scoped identifiers are in `docs/privacy/release-audit-2026-12-04.md`. Do not reset the test's age or repeatedly create new synthetic identities.

## 5. Final Apple submission

Once the phone checks, screenshots, Google verification and privacy follow-up are resolved:

1. Open App Store Connect → SweetMate → Distribution → iOS version 1.0.
2. Recheck screenshots, privacy, age rating, category, availability/pricing, review contact/login and any account-specific compliance warnings. Update the review notes to reflect Google's actual approval and completed acceptance results; the current notes correctly disclose they are pending.
3. Select **Add for Review**, review Apple's validation results, then **Submit for Review**. These actions have not been taken.
4. If Apple approves, **Manually release this version** is selected: choose **Release This Version** when you are ready to launch.

A new build is needed if phone testing finds a native/code problem or you want the latest dependency changes in the binary. No build 64 has been authorized or started. The deployed database fix already works with build 63.

The optional branded authentication domain remains deferred and is not a prerequisite for these tests. No purchase, DNS/authentication-domain change or paid upgrade was made.

## Evidence

- Backup/rehearsal/deployment: `Downloads/SweetMate-release-backups/2026-12-04-184434-rollout/` (private, outside Git).
- Release draft screenshots and safe machine-readable results: `Downloads/SweetMate-release-evidence/2026-12-04-release-preparation/`.
- Current Apple draft: https://appstoreconnect.apple.com/apps/6794171916/distribution/ios/version/inflight
- TestFlight: https://testflight.apple.com/join/Ee5PRBzr
- Apple submission guidance: https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/
- Google verification guidance: https://support.google.com/cloud/answer/13461325?hl=en
