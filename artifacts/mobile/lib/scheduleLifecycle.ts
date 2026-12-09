import { scheduleDateKey, scheduleItemsForDay, scheduleItemTimes, type PersonalScheduleItem } from './personalSchedule.ts';
import { householdDueDate } from './choreTimezone.ts';
export type ScheduleView = 'today' | 'day' | 'done' | 'archived';
const DAY = 86_400_000;
function timestamp(value: string | null | undefined): Date | null { if (!value) return null; const date = new Date(value); return Number.isFinite(+date) ? date : null; }
function endOfDay(day: string | null | undefined, timezone: string): Date | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const parsed = timestamp(`${day}T12:00:00Z`);
  if (!parsed || parsed.toISOString().slice(0,10) !== day) return null;
  return timestamp(householdDueDate(day, 23, timezone, 59));
}
/** Event deadlines are their end; point tasks use their time or due-day end.
 * All-day calendar end dates are exclusive, so use the preceding day's end. */
export function scheduleDueAt(item: PersonalScheduleItem, timezone: string): Date | null {
  const times = scheduleItemTimes(item);
  const end = timestamp(times.end), start = timestamp(times.start);
  if (end) return end;
  if (start) return start;
  if ((item.source === 'google-event' || item.source === 'apple-event') && item.ends_on) {
    const exclusive = timestamp(`${item.ends_on}T12:00:00Z`);
    if (exclusive && exclusive.toISOString().slice(0,10) === item.ends_on) {
      exclusive.setUTCDate(exclusive.getUTCDate() - 1);
      return endOfDay(exclusive.toISOString().slice(0,10), timezone);
    }
  }
  return endOfDay(item.starts_on, timezone);
}
export function scheduleCompletionBoundary(item: PersonalScheduleItem): Date | null {
  const completed = timestamp(item.app_completed_at);
  return completed ? new Date(+completed + DAY) : null;
}
export function scheduleArchiveBoundary(item: PersonalScheduleItem, timezone: string): Date | null {
  if (item.app_completed_at) return null;
  const due = scheduleDueAt(item, timezone);
  if (!due) return null;
  // Match the existing chore policy's seven calendar-day boundary.
  due.setDate(due.getDate() + 7);
  return due;
}
export function isScheduleRecentlyCompleted(item: PersonalScheduleItem, now: Date): boolean {
  const completed = timestamp(item.app_completed_at), end = scheduleCompletionBoundary(item);
  return Boolean(completed && end && +completed <= +now && +now < +end);
}
export function isScheduleArchived(item: PersonalScheduleItem, now: Date, timezone: string): boolean {
  const boundary = scheduleArchiveBoundary(item, timezone);
  return Boolean(boundary && +now >= +boundary);
}
export function visibleScheduleItems(items: readonly PersonalScheduleItem[], now: Date, timezone: string): PersonalScheduleItem[] {
  return items.filter(item => item.app_completed_at ? isScheduleRecentlyCompleted(item, now) : !isScheduleArchived(item, now, timezone));
}
export function scheduleItemsForView(items: readonly PersonalScheduleItem[], day: string, timezone: string, now: Date, view: ScheduleView): PersonalScheduleItem[] {
  if (view === 'archived') return items.filter(item => isScheduleArchived(item, now, timezone));
  if (view === 'done') return items.filter(item => isScheduleRecentlyCompleted(item, now));
  const allowed = visibleScheduleItems(items, now, timezone);
  const matching = new Set(scheduleItemsForDay(allowed, day, timezone).map(item => item.id));
  return allowed.filter(item => {
    if (matching.has(item.id)) return true;
    if (view !== 'today') return false;
    if (item.app_completed_at) return scheduleDateKey(new Date(item.app_completed_at), timezone) === day;
    const due = scheduleDueAt(item, timezone);
    return Boolean(due && scheduleDateKey(due, timezone) < day);
  });
}
