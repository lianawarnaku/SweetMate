# SweetMate: owner actions before launch

December 5, 2026, America/New_York. Candidate **1.0.0 (64)**, source
`f52c6fd5f4b379db24af50ab2d31781116217131`, approved and available to both existing
TestFlight groups. See [verified build 64](testflight-64-2026-12-05.md).
See [fresh preflight results](launch-preflight-2026-12-05.md).
Every device case below is **NOT RUN** until the owner records its observation.

## 1. Supply the device and pending-work inventory

For each tester/device/browser that can write to SweetMate, provide model, OS,
installed build and pending work (yes/no/unknown). Include offline devices and
older tabs. Update through TestFlight in place; preserve storage and journals.
Liana's real household is not a disposable deletion fixture.

Provide one consenting second tester with a disposable account/household for
concurrent edits, invitations and notification delivery. Two accounts used one
after the other do not establish simultaneous-device synchronization.

## 2. Run this phone session and return the results

Record model/OS/build, fixture label, expected/actual result and evidence for any
failure. Use fictional names and amounts. Do not send passwords, reset links,
tokens, MFA codes or real household screenshots.

| ID | Owner action | Passing observation |
| --- | --- | --- |
| P01 | Update the existing signed-in app to 64; reopen and switch households | Session, settings, records and pending actions survive; correct household is shown |
| P02 | On disposable accounts test signup/confirmation, password reset, email/Apple/Google sign-in and invite-link opening | Actual email/link handoff returns to the intended account and household |
| P03 | On two devices complete/undo the same and different test chores concurrently | Correct points, one accepted conflicting transition, retained actionable conflict; both devices converge |
| P04 | Save a test change in airplane mode, force-close after local storage, reopen, reconnect and retry | Stored work survives; one effect or a visible reviewable conflict; no silent loss/duplicate payment |
| P05 | Test bathroom users, Always me/Never me, preferred days and next month's calendar | Assignments and future occurrences agree with eligibility and preferences |
| P06 | Leave a daily chore incomplete across local midnight | Today's occurrence is fresh; yesterday's overdue state does not incorrectly label it |
| P07 | Record partial/full payments and reciprocal net settlement; refresh/reopen | Correct remaining balances; sheet closes; settled records appear in History |
| P08 | Share/check shopping items; return a borrowed item; snooze an outstanding item | Changes persist across devices; returned item stops reminders; snooze lasts one week |
| P09 | Use private personal tasks, household switching, invitation/removal/rejoin fixtures | Private records remain private; removed members lose access without damaging unrelated records |
| P10 | Enable notifications on consenting fixtures; test foreground, background, locked and cold-start delivery | Correct display and exact authorized item opens; no duplicate foreground alert |
| P11 | Deny OS permission, opt out, snooze, resolve target, switch disposable accounts | App stays usable; future sends stop appropriately; retired account/device cannot open another account's data |
| P12 | Test large text/VoiceOver, small display, keyboards/number pads, dark appearance, reduced motion and haptics | Labels readable/announced; Save/Close reachable; no trapped sheets or inaccessible controls |
| P13 | Test analytics off, ordinary opt-in, separate name opt-in, opt-out, sign-out and account switch with dummy labels | Defaults off; ordinary consent does not enable names; disabling analytics clears name consent; consent is not inherited |
| P14 | Delete disposable email and Apple-linked accounts | Private records/provider credentials removed; shared facts anonymized; ownership transfers appropriately; sign-in/revocation behavior verified |

For P13, coordinate with the agent for native network/SDK-queue evidence. A UI
switch alone does not prove outgoing delivery stopped. For P14, the owner performs
the final irreversible deletion; no real account should be deleted for testing.

## 3. Send the Google verification recording

Use the prepared dummy Google Calendar event and Tasks item; their December 5
dates may need moving if recording later. Use the same Google identity linked to
the disposable SweetMate account. Sign-in/password/MFA entry stays off-camera.

Record the actual consent screen and requested permissions, imports of the dummy
Calendar event and Tasks item, private titles/optional Busy sharing, one chore
export to the primary calendar, duplicate-safe repeat export, unchanged Google
Tasks originals, and disconnect/reconnect. Show the genuine unverified warning
if it appears; the owner handles any warning continuation and consent.

Upload an **unlisted YouTube video accessible without sign-in** and send its URL.
The [ready Google review package](google-review-package-2026-12-05.md) contains
the scope explanation and logo appeal. Do not replace missing footage with
persona previews. After approval, provide a consenting Google account outside
the original test-user list for external-user acceptance.

## 4. Send original iPhone screenshots

Capture five screens from the accepted native candidate with fictional data:
My Sweet, household chore chart/Why this split, expenses/net settlement, shopping,
and borrowing. Send full-resolution PNG/JPEG originals, uncropped and unscaled.
The agent can inspect dimensions, prepare the upload set and upload them afterward.
No screenshots are uploaded in the freshly checked Apple draft.

The signed candidate is **iPhone-only** (`UIDeviceFamily = [1]`), so iPad captures
are not requested. Apple's [current screenshot specification](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
accepts medium Dynamic Island images at 1179×2556 or 1206×2622 in portrait;
the actual files and upload slot must be checked together. Do not resize a
browser screenshot to imitate a native screen.

## 5. Resolve owner-only account and vendor details

- Sign into App Store Connect when continuing: its browser session expired.
  The existing API credential still verifies the app draft, but does not prove
  membership/agreements/trader declarations. Review any account banners and
  personally accept any applicable legal agreement. No agreement was accepted.
- Obtain the **Apple OAuth client-secret expiration date only** from the private
  credential record. This is distinct from the valid native provisioning profile
  (expires July 24, 2027). Do not send the secret or private key.
- Send the prepared synthetic-only PostHog follow-up through authenticated
  in-app help, or explicitly instruct the agent to send that specific message.
  Private draft: `Downloads/SweetMate-release-evidence/2026-12-05-launch-preflight/posthog-follow-up-to-send.txt`.
  The two original synthetic events remain queryable. No new deletion or vendor
  message has been sent. Forward the provider's status/backup-erasure response.
- Confirm a secure, independently recoverable destination for the existing private
  database backups and that vendor account recovery/MFA material is accessible
  to you. Do not upload backups or recovery codes into chat. The agent prepared
  the [recovery and monitoring runbook](launch-operations-2026-12-05.md); off-device
  custody and account recovery have not been proven.

## 6. Decisions after the evidence is complete

The agent can finish Google form entry/review follow-up, screenshots upload,
remaining native diagnostics, compatible fixes and the controlled guard canary
after the corresponding inputs arrive. Those are agent work dependent on owner
evidence, not tasks the owner must implement.

After device acceptance and the old-client inventory, confirm that identified
older writers are ready for the supported cutoff. The agent can then execute the
guard activation under the coordinated plan; it has **not** been activated early.

If a code fix requires another native candidate, explicitly request that build.
The checkout's AGENTS.md still requires a release-specific TestFlight request;
this general preparation request is not such a request. Build 64 includes the latest tooling dependency patches. Its successful native
build and TestFlight approval do not substitute for the owner phone checks.

Once all gates pass, approve submission of the accepted build. After Apple
approves it, choose the public release time. Manual release remains selected.
Google and Apple review decisions themselves depend on their reviewers.

The paid branded authentication domain remains optional and deferred; no purchase
or DNS/authentication change is required for the work above.
