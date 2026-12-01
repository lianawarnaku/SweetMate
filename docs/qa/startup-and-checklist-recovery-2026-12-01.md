# Startup recovery and checklist completion — December 1, 2026

## Phone report and scope

Owner reports TestFlight 1.0.0 (58) remains at the animated house/logo before
sign-in on iPhone 17 / iOS 27.2.1. Liana contains real household data; no unsynced
work reported. Exact phone-side failing request is not established. No device
storage, credentials, real chores or expenses were cleared or modified for this
investigation. No new TestFlight build, OTA update, backend deployment or public
release was started for these corrections. Build 58 does not contain them.

## Reproduced startup failure path

AuthGate gated all content on household preference readiness. A failed preference
read returned without setting readiness, leaving the launch overlay indefinitely.
Membership errors could also remain hidden behind that preference gate. Retry
previously waited for pending operations before refreshing discovery, and did not
restart the preference-loading effect. Separately, house assembly and fade relied
on native animation completion callbacks with no bounded fallback.

Known preference failures now reveal recovery without opening household setup or
protected content. Unknown/stalled startup waits reveal a data-preserving Retry
screen after 15 seconds. Session-stage Retry reruns the existing singleton lookup;
household-stage Retry immediately refreshes discovery/preferences while durable
recovery continues independently. Recovery notifications also reload preferences.
The durable journal, operation IDs, content barriers and protected storage remain
in place. Assembly and reveal have bounded fallbacks; these affect decoration,
not account/data readiness. A read-only live Auth health request returned HTTP
200 from this computer; this does not prove connectivity from the owner's phone.

## Checklist

Imported Google items previously stayed visible when checked off that day and
were sorted after unfinished items. They now retain their position only during
the existing 680 ms completion feedback, then disappear from the default list.
Completed records remain saved; View completed items exposes them for undo and
resets when switching day/account scope. Rows use the same departure animation
as chores. There is no special case that retains the final three items.

When the current checklist is empty after completion, a neutral grey check draws
once over 850 ms with a congratulations message, using the existing muted text
color, type aliases, no card background and no confetti. Reduce Motion renders
the complete check immediately. An empty plan with nothing completed does not
show congratulations. Undo or an unfinished item removes the completed state.
The state appears for both the combined personal agenda and chores-only Today.

## Validation

- Workspace typecheck PASS.
- Mobile suite 124/124 test files PASS.
- Startup runtime regression: blocked preferences, timed recovery, session Retry,
  household Retry, protected content gating and immediate membership-error display.
- Actual PersonalAgenda runtime regression: final three items depart, celebration
  waits for departure, records remain, history/undo work and empty plans do not
  falsely congratulate. Existing independent-save and rollback checks still pass.
- git diff whitespace check PASS.

Native animation appearance and launch recovery on the owner's actual phone
remain NOT RUN. Verify in a newly authorized candidate: normal launch; missing
animation callback; slow/failed session or preferences; cold pending journal;
Retry acknowledgement/rejection/offline; account isolation; final three imported
items; mixed chores/Google lists; undo; Reduce Motion; large text and both themes.
Do not reinstall or clear Liana's storage to perform acceptance.
