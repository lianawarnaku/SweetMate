export type NotificationPreferences = {
  chores: boolean;
  expenses: boolean;
  housemate_nudges: boolean;
  prompt_seen: boolean;
  quiet_enabled: boolean;
  quiet_start: number;
  quiet_end: number;
  timezone: string;
};
export type NotificationPermission =
  | "checking"
  | "enabled"
  | "not_requested"
  | "disabled"
  | "quiet"
  | "unavailable";
export function defaultNotificationPreferences(): NotificationPreferences {
  return {
    chores: true,
    expenses: true,
    housemate_nudges: true,
    prompt_seen: false,
    quiet_enabled: true,
    quiet_start: 1320,
    quiet_end: 480,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}
export function quietAt(p: NotificationPreferences, now = new Date()): boolean {
  if (!p.quiet_enabled) return false;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: p.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const minute =
    Number(parts.find((x) => x.type === "hour")?.value) * 60 +
    Number(parts.find((x) => x.type === "minute")?.value);
  return p.quiet_start < p.quiet_end
    ? minute >= p.quiet_start && minute < p.quiet_end
    : minute >= p.quiet_start || minute < p.quiet_end;
}
export function nudgeAlertAllowed(
  p: NotificationPreferences,
  expense: boolean,
  now = new Date(),
) {
  return (
    p.housemate_nudges && (expense ? p.expenses : p.chores) && !quietAt(p, now)
  );
}
export function parseQuietTime(text: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) return null;
  const [h, m] = text.split(":").map(Number);
  return h * 60 + m;
}
export function formatQuietTime(value: number) {
  return (
    `${Math.floor(value / 60)}`.padStart(2, "0") +
    ":" +
    `${value % 60}`.padStart(2, "0")
  );
}
