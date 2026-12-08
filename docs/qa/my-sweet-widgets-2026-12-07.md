# My Sweet progress widgets

Implemented December 7, 2026 in the canonical checkout on main. No TestFlight
build or submission was started.

December 8 follow-up: [TestFlight 68](../release/testflight-68-2026-12-08.md)
compiled and passed signed-artifact checks, including both app-group provisioning
profiles and the embedded WidgetKit extension. It is available to both existing
tester groups. Physical-device rendering and interaction acceptance remain pending.

## Behavior

- Small Home Screen widget plus circular and rectangular Lock Screen variants.
  A compact roof and tiled house body follow the Group house's progress rules:
  completed items fill the body first, overflow progresses the roof.
  The roof width/height ratios come directly from `houseMonitorRoof.ts`. Rounded
  roof images are generated from that same SVG path and transform by
  `scripts/generate-widget-roof.py` (Python/Pillow), then written into the widget
  shared directory. Regenerate `lib/widgetRoofImages.ts` if Group geometry changes.
- Displays completed/total for today's My Sweet chores and personal agenda.
  Includes selected Google Calendar events, Google Tasks and native personal tasks.
  Only explicit completion checkmarks count; elapsed events do not auto-complete.
- Includes eligible overdue chores; excludes skipped/archived chores, other
  members, other households and duplicate IDs. Uses existing 24-hour completed
  chore retention and seven-day incomplete archive rules.
- Calendar items use the agenda timezone; chores use the household timezone.
  Undated personal tasks follow the existing personal agenda selector.
- Tapping opens `sweetmate:///?widget=my-sweet`, selecting My Sweet's Today view
  and revealing earlier chores even if another date/filter was previously open.
- Sync runs globally, independent of the selected tab. App resume and state
  changes refresh the timeline. Account changes/loading/sign-out clear counts.
- Shared app group contains count/grid snapshots, no task titles or credentials.
  Native widgets require a new binary; old binaries skip the absent native module.
- Scheduled midnight and retention entries cover the next two days using the
  latest app data. After 49 hours without an app refresh, the widget asks to open
  My Sweet rather than continuing to show old totals. New server data and
  recurrence materialization require the app to sync; this is not background
  polling. iOS controls when timeline changes become visible.

## Verification completed

- Workspace typecheck passed.
- Mobile tests: 154/154 passed, including new ownership, personal/calendar
  completion, undo, archive, midnight, privacy and expired-cache cases.
- iOS JavaScript export and web export passed.
- Expo iOS prebuild passed without installing pods or producing a native binary.
  Generated Swift target includes all three families; host and extension use
  `group.com.homieapplication.homie`. Generated ignored native directory was
  removed afterward to retain the existing CNG workflow.
- Serialized widget function evaluated successfully for all three families,
  both color schemes, populated and empty states, with the correct deep link.
- Native compilation, actual WidgetKit rendering and phone tap acceptance remain
  unverified: this machine has no available Xcode/simulator toolchain. Export and
  prebuild do not prove native compilation or final widget layout.

## Next native acceptance

1. Build when the owner explicitly requests a native release. Ensure EAS registers
   the widget extension and app-group entitlements for both provisioning profiles.
2. Launch the app and let My Sweet finish syncing, then add each widget family.
3. Compare totals with today's owned chores and visible personal agenda. Complete
   and undo a chore, Google event, Google Task and personal task.
4. Tap from a terminated app, Group, Done and a future-day view. Confirm My Sweet
   opens Today. Check signed-out tap routing through the existing authentication
   gate.
5. Test zero tasks, all done, overflow roof, large counts, light/dark/tinted modes,
   increased text size, VoiceOver and Lock Screen/Always-On visibility.
6. Switch household/account, disconnect Calendar and sign out; previous counts
   must clear. Check offline/stale state, midnight in both timezones, DST and exact
   24-hour/seven-day expiry.

Implementation: `widgets/MySweetProgress.tsx`, `components/MySweetWidgetSync.tsx`,
`lib/mySweetWidget.ts`, and the `expo-widgets` app config plugin. No server
credentials or push update service were added.
