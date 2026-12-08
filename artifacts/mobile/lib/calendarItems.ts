import { scheduleDateKey, type PersonalScheduleItem } from "./personalSchedule.ts";
import { addPlanningDays, planChoreDay } from "./choreDayPlanning.ts";
import type { ChoreDayPreference, ChoreDayOverride } from "./choreDayPlanning.ts";
import { projectChoreChartSchedule } from "./choreChartSchedule.ts";
import { householdDateKey } from "./choreTimezone.ts";
import { validShoppingTime } from "./shoppingSchedule.ts";
import type {
  Chore,
  Expense,
  Roommate,
  ShoppingItem,
  ShoppingList,
} from "@/context/AppContext";

export type CalendarItemType =
  | "personal-task"
  | "chore"
  | "shopping-item"
  | "shopping-list"
  | "expense";

export interface CalendarItem {
  id: string;
  sourceId: string;
  occurrenceId: string;
  type: CalendarItemType;
  title: string;
  description?: string;
  date: string;
  time?: string;
  isRecurring: boolean;
  recurrenceLabel?: string;
  completed?: boolean;
  projected?: boolean;
  amountCents?: number;
  assigneeId?: string;
  payerId?: string;
}

export interface CalendarSources {
  chores: Chore[];
  shoppingItems: ShoppingItem[];
  shoppingLists: ShoppingList[];
  expenses: Expense[];
  roommates: Roommate[];
  currentUserId: string;
  householdId: string | null;
  timezone?: string;
  personalItems?: PersonalScheduleItem[];
  dayPreferences?: readonly ChoreDayPreference[];
  dayOverrides?: readonly ChoreDayOverride[];
}

const DAY_MS = 86_400_000;

/** Formats a Date as a local date-only key without UTC conversion. */
export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parses date-only values at local noon so DST/UTC conversions cannot move a day. */
export function localCalendarDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  if (match && !value.includes("T")) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12);
}

function addMonthsClamped(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
}

function nextOccurrence(date: Date, recurrence: string): Date | null {
  if (recurrence === "monthly") return addMonthsClamped(date, 1);
  const days =
    recurrence === "daily" ? 1 :
    recurrence === "weekly" ? 7 :
    recurrence === "biweekly" ? 14 :
    null;
  if (!days) return null;
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function occurrencesInRange(
  startValue: string,
  recurrence: string | undefined,
  rangeStart: Date,
  rangeEnd: Date,
): Date[] {
  const first = localCalendarDate(startValue);
  if (!first) return [];
  if (!recurrence) return first >= rangeStart && first <= rangeEnd ? [first] : [];
  const result: Date[] = [];
  let cursor = first;
  // Range generation is bounded; this guard also protects malformed legacy rules.
  for (let index = 0; index < 500 && cursor <= rangeEnd; index += 1) {
    if (cursor >= rangeStart) result.push(cursor);
    const next = nextOccurrence(cursor, recurrence);
    if (!next || next <= cursor) break;
    cursor = next;
  }
  return result;
}

function occurrenceKey(type: CalendarItemType, sourceId: string, date: Date): string {
  return `${type}:${sourceId}:${localDateKey(date)}`;
}

export function deriveCalendarItems(
  sources: CalendarSources,
  visibleStart: Date,
  visibleEnd: Date,
  now = new Date(),
): CalendarItem[] {
  const rangeStart = new Date(visibleStart.getFullYear(), visibleStart.getMonth(), visibleStart.getDate(), 0);
  const rangeEnd = new Date(visibleEnd.getFullYear(), visibleEnd.getMonth(), visibleEnd.getDate(), 23, 59, 59, 999);
  const result = new Map<string, CalendarItem>();
  const roommateName = new Map(sources.roommates.map((roommate) => [roommate.id, roommate.name]));

  const householdChores = sources.chores.filter(chore =>
    !sources.householdId || !chore.householdId || chore.householdId === sources.householdId,
  ).map(chore => ({ ...chore, scheduledDate: chore.scheduledDate ?? (sources.timezone
    ? householdDateKey(new Date(chore.dueDate), sources.timezone)
    : localDateKey(localCalendarDate(chore.dueDate) ?? new Date(NaN))) }));
  const savedById = new Map(householdChores.map(chore => [chore.id, chore]));
  // Project the entire household before filtering to this member, so rotations
  // seeded on another member still appear on the correct future dates.
  const occurrences = projectChoreChartSchedule(
    householdChores,
    sources.roommates.map(member => member.id),
    addPlanningDays(localDateKey(rangeStart),-6), addPlanningDays(localDateKey(rangeEnd),6),
    sources.timezone ? householdDateKey(now, sources.timezone) : localDateKey(now),
    { includePendingRecurrences: true, dayPreferences: sources.dayPreferences, dayOverrides: sources.dayOverrides, timezone: sources.timezone },
  );
  // Completed history stays on its completion day, including work due outside
  // the visible range. The projector supplies only missing future occurrences.
  const entries = [
    ...householdChores.filter(chore => !chore.skippedAt).map(chore => planChoreDay(chore,sources.dayPreferences ?? [],sources.dayOverrides ?? [],sources.timezone)).map(chore => ({
      id: chore.id, title: chore.title, assignedTo: chore.assignedTo,
      scheduledDate: chore.scheduledDate ?? (sources.timezone
        ? householdDateKey(new Date(chore.dueDate), sources.timezone)
        : localDateKey(localCalendarDate(chore.dueDate) ?? new Date(NaN))),
      plannedDate: chore.plannedDate,
      weeklyWindowEnd: chore.weeklyWindowEnd,
      completed: chore.completed, recurring: chore.recurring, projected: false,
    })),
    ...occurrences.filter(occurrence => occurrence.projected),
  ];
  for (const occurrence of entries) {
    if (occurrence.assignedTo !== sources.currentUserId) continue;
    const saved = savedById.get(occurrence.id);
    const completion = saved?.completedAt ? new Date(saved.completedAt) : null;
    const validCompletion = completion && Number.isFinite(completion.getTime());
    const date = localCalendarDate(occurrence.completed && validCompletion
      ? (sources.timezone ? householdDateKey(completion, sources.timezone) : saved!.completedAt!)
      : occurrence.plannedDate ?? occurrence.scheduledDate);
    if (!date || date < rangeStart || date > rangeEnd) continue;
    const key = occurrenceKey("chore", occurrence.id, date);
    result.set(key, {
      id: key, sourceId: occurrence.id, occurrenceId: occurrence.id,
      type: "chore", title: occurrence.title,
      description: occurrence.weeklyWindowEnd
        ? `Assigned to ${roommateName.get(occurrence.assignedTo) ?? "you"} · planned ${occurrence.plannedDate} · complete by ${occurrence.weeklyWindowEnd}`
        : `Assigned to ${roommateName.get(occurrence.assignedTo) ?? "you"} · due ${occurrence.scheduledDate}`,
      date: localDateKey(date), isRecurring: Boolean(occurrence.recurring),
      recurrenceLabel: occurrence.recurring, completed: occurrence.completed,
      assigneeId: occurrence.assignedTo, projected: occurrence.projected,
    });
  }

  for(const item of sources.personalItems ?? []) {
    if(item.source!=="personal-task"||item.user_id!==sources.currentUserId)continue;
    const start=item.starts_at;
    const key=start?scheduleDateKey(new Date(start),sources.timezone??'UTC'):item.starts_on;
    if(!key)continue;
    const date=localCalendarDate(key);if(!date||date<rangeStart||date>rangeEnd)continue;
    const id=occurrenceKey('personal-task',item.id,date);
    const time=start?new Intl.DateTimeFormat('en-GB',{timeZone:sources.timezone??'UTC',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(start)):undefined;
    result.set(id,{id,sourceId:item.id,occurrenceId:item.id,type:'personal-task',title:item.title,description:'Private · Only you',date:key,time,isRecurring:false,completed:Boolean(item.app_completed_at)});
  }

  for (const list of sources.shoppingLists) {
    if (!list.plannedDate) continue;
    const date = localCalendarDate(list.plannedDate);
    if (!date || date < rangeStart || date > rangeEnd) continue;
    const key = occurrenceKey("shopping-list", list.id, date);
    result.set(key, {
      id: key, sourceId: list.id, occurrenceId: key, type: "shopping-list",
      title: list.name, description: "Shopping list", date: localDateKey(date), time: validShoppingTime(list.plannedTime),
      isRecurring: false, assigneeId: list.assignedTo,
    });
  }

  for (const item of sources.shoppingItems) {
    if (!item.neededByDate || item.convertedExpenseId) continue;
    const date = localCalendarDate(item.neededByDate);
    if (!date || date < rangeStart || date > rangeEnd) continue;
    const key = occurrenceKey("shopping-item", item.id, date);
    result.set(key, {
      id: key, sourceId: item.id, occurrenceId: key, type: "shopping-item",
      title: item.name, description: item.completed ? "Purchased" : "Needed by this date",
      date: localDateKey(date), time: validShoppingTime(item.neededByTime), isRecurring: false, completed: item.completed,
    });
  }

  for (const expense of sources.expenses) {
    if (expense.voidedAt) continue;
    // The shared expense source has already applied household access rules.
    // A legacy recurrence label is metadata, not a separate repayable IOU.
    // Show only the actual saved record until expense series are implemented.
    for (const date of occurrencesInRange(expense.date, undefined, rangeStart, rangeEnd)) {
      const key = occurrenceKey("expense", expense.id, date);
      const isStoredOccurrence = localDateKey(localCalendarDate(expense.date) ?? date) === localDateKey(date);
      result.set(key, {
        id: key, sourceId: expense.id, occurrenceId: key, type: "expense",
        title: expense.title,
        description: `${expense.settled ? "Settled" : "Unsettled"} · paid by ${roommateName.get(expense.paidBy) ?? "a Sweetmate"}`,
        date: localDateKey(date), isRecurring: false,
        completed: isStoredOccurrence ? expense.settled : false,
        amountCents: expense.amountCents ?? Math.round(expense.amount * 100), payerId: expense.paidBy,
      });
    }
  }

  return [...result.values()].sort((left, right) =>
    left.date.localeCompare(right.date) || (left.time ?? "").localeCompare(right.time ?? "") || left.type.localeCompare(right.type) || left.title.localeCompare(right.title)
  );
}

export function groupCalendarItemsByDate(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const grouped = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const day = grouped.get(item.date);
    if (day) day.push(item);
    else grouped.set(item.date, [item]);
  }
  return grouped;
}
