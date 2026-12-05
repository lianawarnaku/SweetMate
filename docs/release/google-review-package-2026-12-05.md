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

SweetMate combines a private schedule with household chores. calendar.calendarlist.readonly lets users choose calendars. calendar.events.readonly imports selected calendar titles/times; free-busy lacks those details. calendar.events.owned exports a chore to the user's primary calendar only on explicit action; readonly cannot write and app.created cannot target that existing calendar. tasks.readonly imports selected Tasks lists/items; SweetMate completion/time changes do not write back. Identity scopes match the connected account. Older installed builds requested calendar.events; build 63 requests readonly+owned. Legacy scope retirement awaits accepted client migration; no shared-calendar writes are offered. Google content is excluded from analytics/ads. Disconnect and deletion are explained at https://sweetmate.info/privacy.

This explanation is conditional on keeping the legacy declaration. After verified
retirement, remove its sentence and the obsolete console declaration together.
Do not say that broad access is necessary for the narrowed candidate.

## Branding explanation — truthful manual-review draft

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
