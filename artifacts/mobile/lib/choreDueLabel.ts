import { householdDateKey } from "./choreTimezone.ts";
/** Calendar labels must compare dates, not round the remaining hours. */
export function choreDueLabel(value: string, now = new Date(), timezone?: string, scheduledDate?: string): string {
  const due = new Date(value);
  if (!Number.isFinite(due.getTime())) return "Date unavailable";
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dueKey = scheduledDate ?? (timezone ? householdDateKey(due, timezone) : undefined);
  const dueDay = dueKey ? Date.parse(`${dueKey}T00:00:00Z`) : day(due);
  const today = timezone ? Date.parse(`${householdDateKey(now, timezone)}T00:00:00Z`) : day(now);
  const days = Math.round((dueDay - today) / 86_400_000);
  if (days < 0) return `Overdue · originally due ${due.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(timezone ? { timeZone: timezone } : {}) })}`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days}d left`;
}
