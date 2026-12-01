# Household startup blocked by pending-save recovery

December 1, 2026. Report: installed latest app repeatedly shows “We couldn't load
your households. Check your connection and try again” despite working Wi-Fi.

## Reproduction and correction

The message comes from membership discovery in AppContext. The durable fetch
wrapper initializes/replays the local journal before all REST reads, and returns
local HTTP 503 / SM_PENDING when a cold pending operation remains or journal
storage cannot be read. That also blocks household_members and households, so
startup cannot choose a household or expose the household-scoped recovery UI.
This is an app-side failure path; that local response need not contact Supabase.

A regression test reproduced the membership-read HTTP 503 before the correction.
The fix permits GET/HEAD reads of exactly household_members and households to go
to the existing authenticated fetcher before journal initialization. Account/access
metadata does not replace protected household content. All request credentials,
queries, backend RLS and permission errors are preserved. No mutation bypass or
content-read bypass was introduced. Household snapshots, chores and other content
retain the cold-journal protection; operation IDs and saved payloads are unchanged.
Unreadable storage is not cleared, replaced or silently treated as an empty queue.

The generic membership error no longer incorrectly attributes every failure to
connectivity. It states that saved changes have not been cleared.

## Evidence and limits

- Public-key read-only Auth health: HTTP 200, GoTrue v2.199.0.
- Empty REST membership projection/order query: HTTP 200, zero rows, no account
  records retrieved. This does not prove the phone's session/RLS access is valid.
- Targeted regression: failed before patch (503 instead of 200), passed after.
- Regressions cover pending-save startup, preserved journal/operation ID, continued
  shared-snapshot fencing, unreadable-storage startup and untouched storage, and
  propagation of real HTTP 403 access errors.
- Workspace typechecks and all 119 mobile test files: PASS.
- Logs: /tmp/sweetmate-membership-regression.log,
  /tmp/sweetmate-household-startup-types.log,
  /tmp/sweetmate-household-startup-tests.log.

The phone's private journal/session was not inspected; therefore this is a
reproduced cause of the exact reported error, not proof that every possible
failure on that phone has been ruled out. Device confirmation remains pending.
No sign-out, reinstall, storage clearing, account/household deletion, production
write, build or deployment was performed for this correction.

## Release hold

The owner explicitly instructed “dont start testflight build until i say so”
after testing. Keep this correction prepared on main. Do not start a native build,
submit/distribute a replacement or publish an OTA under this fix request. Build 57
remains the installed candidate; this source correction is not on the phone yet.
After a separately requested release, test startup with a preserved cold pending
save, an unreadable journal fixture, normal access and access revocation. Verify
recovery controls and receipt-based replay without clearing any real queues.
