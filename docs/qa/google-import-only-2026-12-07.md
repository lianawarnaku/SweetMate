# Google Calendar import-only

December 7, 2026. Owner requested imported Google events in SweetMate without
creating SweetMate events in Google Calendar. This supersedes earlier export
feature and Google verification recording instructions.

December 8 follow-up: the owner explicitly requested the native release.
[TestFlight 68](../release/testflight-68-2026-12-08.md) is available to both existing
tester groups. Its signed JS bundle includes readonly event scope and excludes
the owned/write scope. Phone imports and fresh consent still need owner testing.

## Changes

- New native OAuth requests contain Calendar events readonly, calendar-list
  readonly, Tasks readonly and identity scopes, with offline access. No write
  scope is requested. Existing broader grants remain accepted for reading.
- My Sweet and Group no longer offer Google Calendar or Both destinations.
  iOS retains the separate explicit Apple Reminders action. Existing saved Google
  destination preferences are no longer used by these screens.
- Mobile legacy Google export calls fail locally without a request. Both backend
  implementations reject the legacy add-chore route. The shared Supabase service
  also rejects non-GET authorized Google API requests before fetching a token.
- Deployed the existing calendar and google-schedule functions with their
  existing JWT gateway settings and in-handler authorization preserved. No
  credentials were rotated and no imported data or existing Google events were
  deleted.
- Updated the privacy policy source and verification review package. Website
  source is prepared, not published by this task. Google console declarations
  remain unchanged pending the accepted read-only native release and review of
  older supported clients. No branding appeal or data-access form was submitted.

## Evidence

- Workspace typecheck passed; 154/154 mobile test programs passed.
- Integration runtime, Google schedule and Google refresh checks passed, covering
  continued paginated imports, renewal and account isolation.
- New tests accept readonly grants, reject write-only/forged scopes, and reject
  legacy export calls and POST requests without contacting Google.
- iOS JavaScript export passed; no native/TestFlight build was started.
- Verified the deployed custom-domain add-chore endpoint returns HTTP 410 with
  `GOOGLE_IMPORT_ONLY`. Connection status still returns HTTP 401 without auth.
  This verifies the production block, not an authenticated phone import.
- Deployment metadata and test logs are in `/tmp/sweetmate-import-*`.

## Phone and verification follow-up

The live server blocks writes immediately, even for older installed apps. The
older app's export menu and OAuth write-permission wording only disappear with
a new native build; that release requires an explicit owner request. No existing
Google authorization is silently revoked or narrowed. After installing that
build, disconnect/revoke the old connection and reconnect for readonly consent.

Record consent, calendar/task-list selection, imported Google events and tasks,
and local completion with unchanged Google originals. Do not demonstrate chore
export. Previously exported Google events remain until the owner removes them
in Google Calendar.
