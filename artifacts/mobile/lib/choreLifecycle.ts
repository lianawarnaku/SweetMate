import type { Chore } from "../context/AppContext";
import { ARCHIVE_INCOMPLETE_AFTER_DAYS } from "./choreArchivePolicy.ts";
import { householdDateKey } from "./choreTimezone.ts";
import { choreLocalDateKey, choreScheduledDate, isChoreActiveOnDay } from "./choreOccurrences.ts";

export const COMPLETED_CHORE_RETENTION_DAYS = 1;
export { ARCHIVE_INCOMPLETE_AFTER_DAYS } from "./choreArchivePolicy.ts";

function validDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function completedRetentionBoundary(chore: Chore): Date | null {
  const completedAt = validDate(chore.completedAt);
  if (!chore.completed || !completedAt) return null;
  return new Date(completedAt.getTime() + COMPLETED_CHORE_RETENTION_DAYS * 24 * 60 * 60 * 1000);
}

export function incompleteArchiveBoundary(chore: Chore): Date | null {
  if (chore.completed || chore.skippedAt) return null;
  const due = validDate(chore.dueDate);
  if (!due) return null;
  const boundary = new Date(due);
  boundary.setDate(boundary.getDate() + ARCHIVE_INCOMPLETE_AFTER_DAYS);
  return boundary;
}

export function isRecentlyCompleted(chore: Chore, now: Date): boolean {
  if (!chore.completed || chore.skippedAt) return false;
  const boundary = completedRetentionBoundary(chore);
  // Unknown or corrupt completion times belong to history, never an endlessly
  // checked active row. Do not invent a new completion time from updatedAt.
  const completedAt = validDate(chore.completedAt);
  return Boolean(boundary && completedAt && Number.isFinite(now.getTime()) && completedAt <= now && now < boundary);
}

/** Hide overdue work after seven days without changing saved obligations. */
export function isArchivedIncomplete(chore: Chore, now: Date): boolean {
  const boundary = incompleteArchiveBoundary(chore);
  return boundary !== null && now.getTime() >= boundary.getTime();
}

/** The review archive contains unfinished/missed work, never checked history. */
export function isArchivedChore(chore: Chore, now: Date): boolean {
  return !chore.completed && Boolean(chore.skippedAt || isArchivedIncomplete(chore, now));
}

/** Where an explicitly undone occurrence can be found without changing its dates. */
export function reopenedChoreDestination(chore: Chore, now: Date, timezone: string): { filter: "today" | "day" | "archived"; day?: string } {
  if (isArchivedChore(chore, now)) return { filter: "archived" };
  const day = chore.plannedDate ?? choreScheduledDate(chore, timezone);
  return day > householdDateKey(now, timezone) ? { filter: "day", day } : { filter: "today" };
}

export function isActiveChore(chore: Chore, now: Date, timezone?: string): boolean {
  const dueDay = chore.weeklyWindowStart ?? (timezone ? householdDateKey(new Date(chore.dueDate),timezone) : choreScheduledDate(chore));
  const today = timezone ? householdDateKey(now,timezone) : choreLocalDateKey(now);
  if (chore.skippedAt || dueDay > today) return false;
  if (isArchivedIncomplete(chore, now)) return false;
  return !chore.completed || isRecentlyCompleted(chore, now);
}

/** A calendar selection may include saved future work that is not due today. */
export function choresActiveOnSelectedDay(chores: readonly Chore[], selectedDay: Date, now: Date): Chore[] {
  return chores.filter((chore) =>
    Number.isFinite(new Date(chore.dueDate).getTime()) &&
    !isArchivedIncomplete(chore, now) &&
    isChoreActiveOnDay(chore, selectedDay) &&
    (!chore.recurrenceEndsOn || choreScheduledDate(chore) < chore.recurrenceEndsOn),
  );
}

export function startOfLocalWeek(value: Date): Date {
  const start = new Date(value);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - start.getDay());
  return start;
}

export function endOfLocalWeek(value: Date): Date {
  const end = startOfLocalWeek(value);
  end.setDate(end.getDate() + 7);
  return end;
}

export function isChoreInCurrentWeek(chore: Chore, now: Date): boolean {
  if (chore.skippedAt || isArchivedIncomplete(chore, now) || (chore.completed && !isRecentlyCompleted(chore, now))) return false;
  const dueKey = choreLocalDateKey(chore.dueDate);
  const todayKey = choreLocalDateKey(now);
  if (!chore.completed && dueKey && dueKey < todayKey) return true;
  const due = validDate(chore.dueDate);
  return Boolean(due && due >= startOfLocalWeek(now) && due < endOfLocalWeek(now));
}

export function activeChores(chores: Chore[], now: Date, timezone?: string): Chore[] {
  return chores.filter((chore) => isActiveChore(chore, now, timezone));
}

/** Apply display retention after projecting the full saved recurrence history. */
export function visibleChoreCalendarItems<T extends { completed?: boolean }>(items: readonly T[], chores: readonly Chore[], now: Date, choreId: (item: T) => string | null): T[] {
  const saved = new Map(chores.map(chore => [chore.id, chore]));
  return items.filter(item => {
    const id = choreId(item);
    if (id === null || !item.completed) return true;
    const chore = saved.get(id);
    return Boolean(chore && isRecentlyCompleted(chore, now));
  });
}
