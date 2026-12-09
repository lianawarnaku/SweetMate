# Shared time-wheel inputs

December 9, 2026 — canonical main.

Every existing editable clock-time field now opens the shared `TimeWheelField`:

- Personal task create/edit, replacing its permanently expanded inline wheel.
- Google task Start/End overrides in My Sweet, replacing 24-hour typed inputs.
- Shopping list calendar scheduling, replacing typed hour/minute and AM/PM buttons.

The popup uses hour, minute and AM/PM wheels, a selected-row rail, the current app
appearance/accent, a read-only existing time zone, and Cancel/Done. The date picker
remains the existing calendar popup. Internal HH:MM storage, task start/end
validation and timezone conversion remain unchanged. Optional fields retain No
time; personal tasks retain the existing optional-time switch.

Changing wheels edits a local draft only. Cancel/backdrop/system Back preserve the
original value. Done is disabled during scrolling so an unsettled old time cannot
be confirmed. Web scrolling snaps after idle; touch momentum, row taps, keyboard
arrows and accessible increment/decrement are supported. Small-height windows use
three visible rows instead of five. No new package, permission or native module.

Verification:

- All 1,440 minute-of-day values round-trip between 24-hour storage and the wheels,
  including midnight/noon and 23:59.
- Actual field runtime tests: cancel/reopen, explicit confirmation, scrolling gate,
  optional clear, disabled state and blank defaults.
- Actual wheel runtime tests: scroll offsets, settling, keyboard adjustments and
  selected-value accessibility attributes.
- Existing Google-task scheduling runtime tests now use the real field's onChange
  contract and continue checking timezone conversion and preservation of time
  blocks when period controls change.
- Local browser: opened Shopping time popup, scrolled minutes from 00 to 12,
  switched AM/PM; Cancel kept 9:12 AM; Done applied 9:12 PM. Saved the list schedule
  and reopened it to verify Dec 9 · 9:12 PM. Only a local QA test list was used.
- Final workspace typecheck/mobile suite/web export recorded in commit response.

Physical iOS/Android wheel gestures, screen readers, native nested-modal behavior,
and large dynamic text still need on-device QA. No TestFlight/native release
build was started.
