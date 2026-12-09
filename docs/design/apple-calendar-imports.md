# Apple Calendar imports

Implemented December 9, 2026. iOS imports use the installed expo-calendar legacy
EventKit API. No new native package, backend table, OAuth client, or paid provider.
The calendar config plugin now explains importing and generates the iOS full-access
purpose string. Apple requires full Calendar permission to read events; the app
adapter exposes only permission checks, calendar enumeration and event reads.

## User flow

Settings → Profile → Apple Calendar → Connect Apple Calendar. The same connection
entry also appears beneath the My Sweet calendar. Connect is the only action that
requests permission. Select event calendars and choose Import calendars. Calendar
account/source labels and a warning when Google is connected help avoid importing
the same calendar through both providers. This is a selection warning, not automatic
cross-provider deduplication. No calendars are selected by default.

Imports appear alongside Google and personal schedule items with the existing
Day/Night grouping, date grid, completion controls, animation and widget count.
Apple details identify the source and device-local storage. Completion changes only
SweetMate state. Source edits must be made in Apple Calendar. Stop importing hides
Apple items immediately and invalidates in-flight reads without affecting Google,
personal tasks or the original events. OS permission can be changed in iPhone Settings.

## Local data and refresh

Calendar selections, minimal imported event fields and checkmarks use AsyncStorage,
scoped by SweetMate user and household. Nothing is uploaded to Supabase or shared
with household members. Checkmarks are device-specific and do not sync to another
phone. The widget receives existing aggregate counts, not event titles.

Refresh on connection, foreground, every 60 seconds while active, manual refresh,
and navigation to an uncached day. No continuous/background sync promise. The cache
includes today minus eight/plus 46 days and an additional selected-day range when
needed, preserving today's widget data during future/past browsing. Successful reads
replace cached events so deletions disappear; failed reads retain cached results.
Permission denial/revocation hides imports. Recurring occurrences use calendar ID,
EventKit item ID and original occurrence date; nonrecurring edits preserve IDs.
A provider rebuilding EventKit identifiers can reset the local completion identity.

## Validation

Workspace typecheck and full mobile test suite. New store tests exercise permission
prompts/denial/revocation, persistence/restart, calendar deselection, deletes/edits,
recurrence separation and moved occurrences, all-day exclusive ends over DST,
account/household isolation, offline refresh, uncached-date navigation, late fetches
after disconnect, in-flight completion and local-write rollback. Integration tests
verify Apple completion never calls the Google RPC and Google disconnect retains
Apple items. Widget and caught-up tests include Apple with Google disabled.

Web export succeeds. Actual browser settings show the connection next to Google
and explain iPhone/iPad availability. Web cannot enumerate real Apple calendars;
no fake native permission flow was used to claim verification.

## Required phone QA for a future requested build

- Connect, approve full access, pick iCloud and read-only/subscribed calendars.
- Deny access, enable it in Settings, reconnect; revoke while connected.
- Check/uncheck and restart the app; confirm widget fraction matches My Sweet.
- Edit/delete a source event, return to SweetMate and manually refresh.
- Check one recurring occurrence; verify another stays unchecked.
- Test all-day, overnight, moved recurrence and daylight-saving events.
- Deselect a calendar and stop importing during refresh; ensure items stay gone.
- Connect Google too; select each calendar through one provider to avoid duplicates.
- Switch household, account and sign out; verify no other scope's imports appear.

No EAS/TestFlight build was started. Native EventKit/permission presentation must
be tested on an iPhone; the browser checks and injected-adapter tests do not replace it.
