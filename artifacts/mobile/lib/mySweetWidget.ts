import { scheduleItemsForView, scheduleCompletionBoundary, scheduleArchiveBoundary } from "./scheduleLifecycle.ts";
import { HOUSE_MONITOR_BODY_SIZE, HOUSE_MONITOR_ROOF_WIDTH, HOUSE_MONITOR_ROOF_HEIGHT } from "./houseMonitorRoof.ts";
import type { Chore } from "../context/AppContext";
import { activeChores, completedRetentionBoundary, incompleteArchiveBoundary } from "./choreLifecycle.ts";
import { choreScheduledDate, isChoreActiveOnDay } from "./choreOccurrences.ts";
import { householdDateKey, householdDueDate } from "./choreTimezone.ts";
import { advanceScheduledDate } from "./choreSchedule.ts";
import { scheduleDateKey, type PersonalScheduleItem } from "./personalSchedule.ts";
import { getHouseMonitorProgress } from "./houseMonitorProgress.ts";

export type MySweetWidgetProps = {
  roofWhiteURI?: string; roofDarkURI?: string;
  completed: number; total: number; grid: number; filled: number; roof: number;
  ready: boolean; validUntil: number; roofWidthRatio: number; roofHeightRatio: number;
};
export type MySweetWidgetSource = {
  chores: Chore[]; items: PersonalScheduleItem[]; userId: string;
  householdId: string | null; timezone: string; agendaTimezone: string;
  calendarEnabled: boolean; ready: boolean;
};

/** Today's My Sweet obligations, independent of whichever tab/filter is open. */
export function mySweetWidgetSnapshot(source: MySweetWidgetSource, now: Date): MySweetWidgetProps {
  const geometry = {roofWidthRatio: HOUSE_MONITOR_ROOF_WIDTH / HOUSE_MONITOR_BODY_SIZE, roofHeightRatio: HOUSE_MONITOR_ROOF_HEIGHT / HOUSE_MONITOR_BODY_SIZE};
  if (!source.ready) return {...geometry,completed: 0, total: 0, grid: 1, filled: 0, roof: 0, ready: false, validUntil: 0};
  const day = householdDateKey(now, source.timezone);
  const owned = [...new Map(source.chores.filter(c => c.assignedTo === source.userId &&
    (!source.householdId || !c.householdId || c.householdId === source.householdId)).map(c => [c.id, c])).values()];
  const chores = activeChores(owned, now, source.timezone).filter(c => !c.skippedAt &&
    (isChoreActiveOnDay(c, now, source.timezone) || (c.completed && (c.completedAt
      ? householdDateKey(new Date(c.completedAt), source.timezone) === day
      : choreScheduledDate(c, source.timezone) === day))));
  const schedule = [...new Map(scheduleItemsForView(source.items.filter(item =>
    item.user_id === source.userId && (item.source === "personal-task" || item.source === "apple-event" || source.calendarEnabled)),
    scheduleDateKey(now, source.agendaTimezone), source.agendaTimezone, now, "today").map(item => [item.id, item])).values()];
  const total = chores.length + schedule.length;
  const completed = chores.filter(c => c.completed).length + schedule.filter(i => Boolean(i.app_completed_at)).length;
  const progress = getHouseMonitorProgress(total, completed);
  return { ...geometry, total, completed, grid: progress.gridSquares, filled: progress.filledSquares,
    roof: progress.roofCompletionRatio, ready: source.ready, validUntil: now.getTime() + 3_600_000 };
}

/** Scheduled entries keep midnight and retention changes working while suspended. */
export function mySweetWidgetTimeline(source: MySweetWidgetSource, now = new Date()) {
  const times = new Set([now.getTime()]);
  // Include exact lifecycle boundaries and both time zones' date transitions.
  for (const chore of source.chores) {
    const boundary = (chore.completed ? completedRetentionBoundary(chore) : incompleteArchiveBoundary(chore))?.getTime() ?? NaN;
    if (boundary > now.getTime() && boundary < now.getTime() + 48 * 3_600_000) times.add(boundary);
  }
  for (const item of source.items) {
    const boundary = (item.app_completed_at ? scheduleCompletionBoundary(item) : scheduleArchiveBoundary(item, source.agendaTimezone))?.getTime() ?? NaN;
    if (boundary > now.getTime() && boundary < now.getTime() + 48 * 3_600_000) times.add(boundary);
  }
  for (const timezone of new Set([source.timezone, source.agendaTimezone])) {
    let day = householdDateKey(now, timezone);
    for (let offset = 1; offset <= 2; offset++) {
      day = advanceScheduledDate(day, 'daily');
      times.add(Date.parse(householdDueDate(day, 0, timezone)));
    }
  }
  const entries = [...times].sort((a,b) => a-b).map(time => ({date: new Date(time), props: {...mySweetWidgetSnapshot(source, new Date(time)), validUntil: now.getTime() + 49 * 3_600_000}}));
  entries.push({ date: new Date(now.getTime() + 49 * 3_600_000), props: { ...entries[0].props, ready: false } });
  return entries;
}
