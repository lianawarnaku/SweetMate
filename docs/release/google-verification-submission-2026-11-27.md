# Google verification submission package

## December 4 live follow-up — recording preparation

Inspected project `homie-502522` in the owner's signed-in Chrome session. Google still reports branding not shown and data access not verified. Ran the automated branding check for the current white-house-on-black logo: the same identity/uniqueness finding remains. Opened the manual-review route and selected Other, with the explanation below entered as an unsaved draft. The combined submission cannot proceed without scope justification and a real YouTube demonstration URL. No manual-review submission or Google approval occurred.

The Data Access page still declares the narrower readonly/owned event scopes plus the broad legacy `calendar.events`, calendar-list, Tasks read and identity scopes. No scopes, clients, secrets or audience settings were edited. Audience was freshly confirmed External / In production, 1 user / 100 user cap. Two Web clients remain listed: SweetMate Calendar Server and Homie Client; client coverage still must be reconciled with the recorded OAuth workflows rather than assuming the old client is unused.

The owner confirms iPhone TestFlight `1.0.0 (62)` and a separate Google account for dummy data. Source at build 62's recorded commit `d7594d42fe99fa160ee595b60eed2d8cf121d2f3` requests `calendar.events.readonly`, `calendar.events.owned`, `calendar.calendarlist.readonly`, `tasks.readonly` and identity scopes. Start with that candidate; no new build is required just to prepare the video, and no new native build is authorized or started here.

The six-person browser fixture is a real local SweetMate app with dummy household accounts, but its Google OAuth and provider secrets are not configured. It can supply a clearly labeled household overview, not evidence of real Google consent or successful provider API calls. The Google portion must use the actual connected app and a real Google demo account. SweetMate sign-in and Calendar connection must use the same Google identity.

Normal-TLS curl checks confirmed public homepage/privacy/support/deletion responses contain SweetMate. The live privacy page contains narrower-scope and Limited Use text. Python's default certificate-store check failed locally; TLS validation was not disabled, and the subsequent system-curl checks succeeded normally.

### Current manual-review explanation (659 characters)

> Please manually review SweetMate’s current white-house-on-black logo. This is the same house mark used by the SweetMate app and its public website, https://sweetmate.info/. The roof and four rounded window shapes represent a shared household, which is the app’s purpose: organizing chores, shopping, expenses and borrowing among roommates. The mark is presented with the SweetMate name and does not contain Google branding or imply Google endorsement. Please review the logo in that product context and let us know if a specific similarity or additional identity evidence must be addressed. We are not claiming a registered trademark or prior Google approval.

### Current scope explanation (entered, not saved)

> SweetMate combines a user’s private schedule with household chores. calendar.calendarlist.readonly lets users select subscribed calendars. calendar.events.readonly imports titles/times from selected owned or shared calendars; free/busy lacks these details. calendar.events.owned exports a chore copy to the primary calendar only when the user explicitly chooses export; read-only cannot create an event, and app.created cannot target an existing primary calendar. tasks.readonly imports selected task lists/items; checks and custom times in SweetMate do not edit Google originals. Identity scopes match the connected account. Legacy calendar.events remains declared for older installed builds; build 62 and current source request the narrower readonly+owned pair. Shared-calendar writes are not a feature. Google data is excluded from analytics/ads. Users can disconnect and request deletion: https://sweetmate.info/privacy.

### Prepared live Google fixtures — December 4

The owner identified `liana.warnaku@gmail.com` for the demo. This is already the signed-in Google project owner and historical testing account, not a new outside-test-list account. Do not claim outside-list acceptance from it. A different Google account remains necessary for that check.

Created only these synthetic Google records through the signed-in Calendar UI:

- Private calendar: **SweetMate verification demo**; Eastern / New York timezone.
- Event: **SweetMate demo study session**, December 5, 2026, 2:00–2:30 p.m. Eastern, on that new calendar. No guests or notifications; marked Free. Verified by searching the exact title: one saved result, matching date/time/calendar and description.
- Tasks list: **SweetMate verification demo**.
- Task: **SweetMate demo — Buy paper towels**, due December 5, 2026. Verified after browser reload: one active task in that list.

Existing personal event/task records were not changed. Only the new Tasks list is selected for the desktop Tasks demonstration; My Tasks was hidden from that view to avoid displaying personal task content. This does not change import selections in SweetMate. Do not select real calendars/lists for the recording. Export still targets the primary calendar, so any exported demo chore must be identified separately from the source demo calendar.

No SweetMate Google connection, import, export, disconnection or phone recording has been performed in this follow-up yet. Ask the owner for the current phone connection status before guiding that portion. No new TestFlight build was started.

### Recording sequence to guide with the owner

1. Prepare the separate demo Google account with a disposable calendar, an event named `SweetMate demo study session`, and a Tasks list/item named `SweetMate demo` / `Buy paper towels`. Choose a near-future date/time and record the timezone. Keep all content synthetic.
2. Record the exact TestFlight version and optionally a short, separately labeled six-person local household overview. Do not splice local screenshots into a claimed native/provider flow.
3. On build 62, sign into SweetMate with the demo Google account and use a disposable household. Complete account/password/MFA entry off-camera. Once signed in, start a recording before the explicit Google connection; show every requested permission in English and the actual unverified warning if present. The owner operates any security-warning continuation; do not fabricate or hide consent evidence.
4. Select the demo calendar and Tasks list. Show the imported event/task, title/date/time, and show that a SweetMate completion check leaves its Google original unchanged.
5. Create a dated demo chore, explicitly export to the primary Google calendar, and show its correct date. Repeat export and confirm only one copy.
6. Show disconnect; imported records stop/clear while the exported Google copy remains. Demonstrate reconnect/refresh separately. Never delete the owner's real account or revoke the owner's main Google connection for a demo.
7. Review the recording for complete consent/scope/client coverage and secrets/private notifications. Supply a reviewer-accessible real YouTube URL (the current form explicitly asks for YouTube). Do not insert a placeholder URL.
8. Reconcile or retire the broad legacy declaration only after confirming the old-client support plan; then save the justification/video, refresh the combined branding review, and submit the complete truthful package.
9. Verify the demo account was not on the original test-user list before claiming outside-list acceptance. A successful unverified connection is not approval. Google may also require a repeat acceptance after review approval.


November 29 read-only follow-up: see the [current console review and recording
plan](google-console-and-demo-2026-11-29.md). Branding remains blocked by the
logo-identity finding; the demo field is empty. New white-house-on-black assets
are prepared locally at the owner's request but have not replaced Google's saved
logo. The older black-house appeal paragraph below is historical and must not be
submitted unchanged for a new asset. No scope, credential, audience, review or
release setting was changed during that follow-up.

Updated November 28 for homie-502522 / SweetMate Calendar Server. The existing
client ID, client secret and Supabase callback are preserved. Website publication
is complete. The owner approved publishing at action time; Audience is now
**External / In production**. The 100-user unverified cap and warning still apply.
No native build, TestFlight release or purchase was performed.

The existing logo failed Google's automated identity check. The manual-review
path opens a combined branding/data-access submission, which requires a real
YouTube demo URL and scope justification. The 902-character explanation below was
entered, but cannot be saved while the video is missing. The owner deferred the
video. A private Google Calendar reminder is confirmed for November 29 at
10:00 AM Eastern. No appeal or data-access verification was submitted and Google
approval has not been obtained. Keep the staged browser draft; its contents are also here
so an interrupted browser does not lose the preparation.

## Entered scope explanation (902 characters; not yet saved)

> SweetMate combines a user's private schedule with household chores. calendar.calendarlist.readonly lets users select calendars. calendar.events.readonly imports titles/times from selected owned/shared calendars; free-busy lacks the schedule details. calendar.events.owned creates a chore copy in the primary calendar only on explicit export; read-only cannot write and app.created cannot target an existing primary calendar. tasks.readonly imports selected Tasks lists/items; SweetMate checkmarks do not edit Google originals. Identity scopes match the connected account. Legacy calendar.events is retained for installed iOS 1.0.0 (54), which requests it for event imports/primary export. Updated source replaces it with readonly+owned; shared-calendar writes are not a feature. Google data is excluded from analytics/ads. Users can disconnect and request deletion under https://sweetmate.info/privacy.

## Prepared branding appeal (not yet submitted)

The uploaded house mark is the existing SweetMate iOS app icon: a black roof over
four rounded squares. It represents the shared-home product and is paired with
the SweetMate name. It contains no Google product name or Google trademark.
Request manual review of the logo-identity finding, with https://sweetmate.info/
as the public product reference. Do not claim a registered trademark or approval.
Select the actual applicable appeal-reason option shown in the console; none was
yet selected or saved in the final form.

## Scope justification for the next candidate

| Scope | User-visible purpose | Restriction |
| --- | --- | --- |
| openid, email, profile | Sign in and match the connected Google account | No Gmail access |
| calendar.calendarlist.readonly | Let the user choose subscribed calendars | Does not modify the list or sharing |
| calendar.events.readonly | Automatically import events from selected calendars, including shared ones | No edits to shared-calendar events |
| calendar.events.owned | Explicitly add a SweetMate chore to the user's primary Google calendar | Requests never target another calendar for export |
| tasks.readonly | Import Google Tasks lists/items | SweetMate checkmarks/time changes do not edit Google Tasks |

Temporary calendar.events is still declared for installed builds that request it.
The new client does not request it. After the corrected candidate passes phone
acceptance, remove this obsolete declaration before the final narrow-scope review,
or explicitly justify its continued legacy use to Google. Existing grants remain
compatible on the backend; do not rotate working credentials to migrate scopes.

## Demonstration script (record the actual app and exact permissions)

1. Show SweetMate's name/version and the public homepage, privacy, support and
   deletion URLs. Show the matching project/client, without revealing credentials.
2. Sign in with a dedicated review account. Show that ordinary sign-in does not
   silently connect Calendar. Open Settings → Google schedule / Connect.
3. Show the full Google consent flow and all requested permissions in English.
   If Google offers individual scope checkboxes, grant the demonstrated feature's
   requested access. Show rejection/cancellation returning safely to the app.
4. Select a disposable calendar and Tasks list, import a named dummy event and
   task, show their SweetMate details and active-event timer. Check an item and
   show its original Google record remains unchanged.
5. Export a disposable chore to the primary calendar, show its due date and
   retry once to demonstrate duplicate prevention. Do not export shared-calendar
   edits or claim the app supports Google Task writeback.
6. Show household import choices are separate, and roommate activity shares only
   Busy/end time when the user enables that setting.
7. Disconnect in Settings, show imports stop, and demonstrate the account-deletion
   route using only an explicitly disposable account or stop before final deletion.
8. End with support/privacy links and the Google Limited Use disclosure.

Use dummy names only. Keep passwords, OAuth/session tokens, reset links, client
secrets, real calendar details and MFA credentials out of the recording. An
unlisted YouTube/video URL must be accessible to Google reviewers without a login.
Do not present synthetic consent screens, stubbed provider calls or generated
footage as live OAuth evidence. Identify the demonstrated platform/version
accurately and show the implementation and exact permissions submitted for review;
Google determines whether the demonstration meets its requirements.

## Submission gates

- [x] Homepage, privacy, support and deletion pages live on sweetmate.info.
- [x] SweetMate logo/name, contacts and authorized domains saved.
- [x] Actual Calendar-list and Tasks scopes declared; new narrower event scopes saved.
- [x] Compatible backend scope policy implemented and tested locally.
- [x] Compatible Calendar backend deployed; anonymous requests rejected.
- [x] Calendar and Tasks APIs both verified in the existing project's Enabled APIs list.
- [ ] Exercise live imports, including Tasks; enabled APIs alone do not prove syncing.
- [ ] Demonstrate the actual requested permissions with real Google consent/API calls, including partial consent, refresh and reconnect. Native acceptance stays on the separate phone release checklist.
- [ ] Retire/justify the temporary broad legacy scope.
- [ ] Owner-reviewed demonstration video uploaded and reviewer-accessible URL supplied.
- [x] Switch audience to Production with owner action-time approval; live status verified.
- [ ] Submit truthful branding appeal and scope verification once the actual demo URL is available.
- [ ] Resolve Google's review requests and receive approval.
- [ ] Test an external Google account absent from the test-user list, including
  a repeated connection and normal subsequent syncing.

No paid branded auth domain, new OAuth client, purchase or native release is
included in this preparation. Google determines review requirements and timing.
