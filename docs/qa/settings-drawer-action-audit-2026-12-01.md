# Settings drawer action audit — December 1, 2026

Source/runtime audit requested before another build. TestFlight 60 stays on hold.
The actual drawer, header actions, section-navigation hook and extracted actual
collapsible settings component are exercised with mocked React Native adapters.
This verifies callbacks/state transitions; physical-phone gestures, screen-reader
focus and animation appearance remain NOT RUN. No live account removal, sign-out,
financial update or household fixture was invoked.

## Category buttons

| Button | Destination | Verified behavior |
| --- | --- | --- |
| Profile | profile | Own measured section anchor |
| Household | household | Own anchor; expands household section when collapsible |
| Household Preferences | planning | Own anchor; expands planning controls |
| Notifications | notifications | Own panel anchor |
| App Preferences | preferences | Own anchor; expands preference controls |
| Privacy & Diagnostics | privacy | Own anchor; expands privacy controls |
| Help | help | Own help anchor |
| Account | account | Own anchor; expands account controls without executing them |

Each actual button closes the drawer and pushes exactly one matching settings
route. Rapid repeat taps cannot stack duplicate screens. Invalid section IDs
cannot route to account operations. Anchors in the actual settings source and
collapsible default-open wiring were checked for every category.

## Dismissal and entry points

Runtime checks pass for Close, outside tap, left swipe, cancelled swipe, hardware
Back, accessibility escape, web Escape, route change and reopening. Shared entry
is exercised on My Sweet, Group, Expenses, Shopping, Borrow and Leaderboard paths.
The header settings button opens the drawer in tabs and retains direct-settings
fallback outside it. The alerts button retains its independent alerts route.
Existing gesture-policy tests cover edge ownership, vertical scroll, multitouch,
flick velocity and minimum movement. Existing tab interactions also pass.

## Fixes

- Guard navigation so rapid taps push one settings route.
- Bound closing with a generation-checked fallback: a missed native animation
  callback cannot leave an invisible drawer blocking the active tab; stale close
  timers cannot dismiss a reopened drawer.
- Add web Escape-key dismissal.
- Recalculate category scroll after late layout changes, rather than treating the
  first measured offset as final. Once the user starts scrolling, stop automatic
  repositioning. Cancel scheduled frames on unmount and ignore invalid targets.

Workspace typecheck PASS; all 128/128 mobile test files PASS; separate actual
collapsible-component runtime and wiring checks PASS; whitespace check PASS.
No backend deployment, native build or TestFlight distribution was started.
Installed build 59 does not contain these corrections or the prepared rejected-
save Review controls. Existing data and unrelated work remain untouched.
