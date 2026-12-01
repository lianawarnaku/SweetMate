import assert from "node:assert/strict";
import {
  defaultNotificationPreferences,
  nudgeAlertAllowed,
  parseQuietTime,
  quietAt,
} from "./notificationPolicy.ts";
const p = { ...defaultNotificationPreferences(), timezone: "America/New_York" };
assert(!quietAt(p, new Date("2026-12-02T03:00:00Z")));
assert(!quietAt(p, new Date("2026-12-02T13:00:00Z")));
assert(
  !quietAt(p, new Date("2026-07-01T12:00:00Z")),
  "daylight-saving timezone is used",
);
assert(
  !quietAt(
    { ...p, quiet_start: 600, quiet_end: 720 },
    new Date("2026-12-02T16:00:00Z"),
  ),
);
assert(
  !nudgeAlertAllowed({ ...p, quiet_enabled: false, expenses: false }, true),
);
assert(
  nudgeAlertAllowed({ ...p, quiet_enabled: false, expenses: false }, false),
);
assert(
  !nudgeAlertAllowed(
    { ...p, quiet_enabled: false, housemate_nudges: false },
    false,
  ),
);
assert.equal(parseQuietTime("24:00"), null);
assert.equal(parseQuietTime("22:61"), null);
assert.equal(parseQuietTime("22:00"), 1320);
console.log(
  "Nudge preferences respect category/master switches, legacy quiet-hour removal and time parsing compatibility.",
);

assert.equal(quietAt({...p,quiet_enabled:true},new Date("2026-12-02T03:00:00Z")),false,"legacy quiet-hour settings cannot suppress nudges");
