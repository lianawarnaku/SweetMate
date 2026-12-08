# Google verification: ready review material

December 5, 2026. Project `homie-502522`, SweetMate. This supersedes historical
logo/build wording; no existing credentials, scopes or clients were changed.

## Current console evidence

Verification Center says branding is not shown to users and data access is not
verified. The combined preparation form reports missing scope justification and
demo video; its Confirm control is disabled. The logo-identity finding remains.
Publishing the audience was completed previously; it is not scope approval.

Two Web application clients are still listed: **SweetMate Calendar Server** and
**Homie Client**. Neither was deleted or rotated. Reconcile actual supported flows
and demo coverage for both before submission; a second registered client must not
be described as already retired. Two-secret warnings do not establish misuse or
justify deleting working credentials during release preparation.

## Scope explanation — paste after real video is available

December 7: the owner requested Google Calendar import-only behavior. New app
code requests calendar.events.readonly, calendar.calendarlist.readonly and
 tasks.readonly, plus identity/offline access. It no longer requests write scopes.
Server exports are disabled, including for old installed apps. Before final
submission, reconcile the console's remaining legacy calendar.events and
calendar.events.owned declarations with the accepted read-only native build.
Do not claim old grants were automatically narrowed or delete active clients.

SweetMate displays a private schedule alongside household chores.
calendar.calendarlist.readonly allows users to select calendars;
calendar.events.readonly imports selected event titles and times; free-busy lacks
these details. tasks.readonly imports selected task lists and tasks. SweetMate's
completion/time changes stay local and do not modify Google originals. No
Google Calendar events are created, edited or deleted. Identity scopes match the
connected account. Google content is excluded from analytics and ads. Disconnect
and deletion are described at https://sweetmate.info/privacy.

Video: demonstrate consent, calendar/task-list selection, imports and local-only
completion. **Do not record chore export**; that feature has been removed at the
owner's request. The earlier owner handoff's export steps are historical.

## Branding explanation — truthful manual-review draft

December 7 follow-up: the owner explicitly requested submission. In the live
console, View issues → I believe the issues found are incorrect → Proceed opens
the combined Prepare for verification form. Reason "The finding is incorrect"
and the explanation below were entered. Confirm remains disabled because scope
justification and the real demo video are missing. No appeal has been submitted;
the prepared form was left open as a handoff. Do not remove working scopes or
invent a video to bypass this blocker.

Please manually review the logo-identity finding for SweetMate. The house mark is
the product's existing shared-home identity, used for its iOS app and public
website at https://sweetmate.info. SweetMate organizes household chores, shopping,
expense records and borrowing. The mark is not a Google logo and does not claim
Google affiliation or endorsement. Please assess the mark together with the
SweetMate app name and matching public website. No registered trademark or prior
Google approval is claimed.

Select only the appeal-reason option that accurately fits the console. No appeal
has been submitted, and this text does not assert that Google will accept it.

## Recording and submission gates

Use the exact sequence in [the owner handoff](owner-launch-handoff-2026-12-05.md).
Required input is the real reviewer-accessible YouTube URL, not a placeholder.
Review the entire recording for passwords, MFA, tokens and unrelated content.
Associate each active OAuth client with an actually demonstrated flow or a
documented retirement decision. Keep provider original data private; no Google
imports may be sent to analytics as part of this demonstration.

After the owner supplies the video and migration evidence, the agent can complete
the missing form fields and review the final package. Resolve branding and data
access approval before claiming the unverified warning/user restriction is gone.
Repeat real import/export/reconnect acceptance with an account outside the original
test-user list after approval.

References: [Google sensitive-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification),
[Google verification help](https://support.google.com/cloud/answer/13461325).

December 8 update: optional calendar Busy sharing has been retired. Do not look
for its toggle or include it in the verification video. Private imports remain.

## December 8: video supplied and console preparation updated

Owner supplied https://www.youtube.com/watch?v=bqhcY0Ln-7w. The live YouTube
page shows SweetMate Google Verification, Unlisted, 4:01. Calendar sign-in
recording precedes calendar/task selection and My Sweet import demonstration.
The recording includes an iOS “Website Not Allowed” interruption for the custom
auth domain, retries, and an existing-grant consent page. It does not visibly
show the OAuth client ID in the authorization URL. Do not describe it as fully
satisfying Google's end-to-end/client-ID evidence requirements.

Saved in Google Data Access: removed legacy calendar.events.owned and
calendar.events declarations; retained calendar.calendarlist.readonly,
calendar.events.readonly, tasks.readonly and identity scopes. Saved the supplied
video link and this 663-character scope justification:

> SweetMate displays a user's private Google schedule alongside household chores in My Sweet. calendar.calendarlist.readonly lists calendars so the user can choose which to import. calendar.events.readonly reads selected event titles and times; free-busy is insufficient because it omits event details. tasks.readonly reads task lists and selected tasks for the same daily view. Identity scopes identify the connected Google account. Google access is import-only: SweetMate does not create, edit or delete Google events or tasks, and completion changes stay local. Users can disconnect Google in Settings. Calendar and task content is not used for ads or analytics.

Re-entered the branding appeal reason “The finding is incorrect” and the
506-character explanation above in Prepare for verification. Confirm is enabled,
but was not clicked: client-ID/end-to-end video evidence and coverage of both
registered clients remain unresolved. Both SweetMate Calendar Server and Homie
Client remain registered; no credentials were changed or deleted.

Published the already prepared import-only/retired-Busy privacy wording to the
existing Cloudflare Pages production project, with policy update date December 8.
All 19 website tests passed. The published-pages verifier confirms all five page
routes, auth-confirm.js, actual 404, expected contents and security headers over
normal verified TLS. The live privacy page now describes read-only imports, local
completion, disabled legacy exports and no household calendar availability sharing.
No native app release was started.
