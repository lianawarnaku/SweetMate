import { canonicalDefinition } from "./choreIdentity.ts";
import type { Chore } from "../context/AppContext";
import {
  deriveCalendarItems,
  localCalendarDate,
  localDateKey,
} from "./calendarItems.ts";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const members = [
  { id: "a", name: "A", color: "#000", points: 0, weeklyPoints: 0 },
  { id: "b", name: "B", color: "#111", points: 0, weeklyPoints: 0 },
];
const oneOff: Chore = {
  id: "one",
  householdId: "home-a",
  title: "One off",
  assignedTo: "a",
  dueDate: new Date(2026, 6, 27, 23, 59).toISOString(),
  completed: true,
  completedAt: new Date(2026, 6, 29, 20).toISOString(),
  points: 10,
  category: "other",
};
const recurring: Chore = {
  id: "monday",
  householdId: "home-a",
  title: "Recurring",
  assignedTo: "a",
  dueDate: new Date(2026, 6, 27, 23, 59).toISOString(),
  initialDueDate: new Date(2026, 6, 27, 23, 59).toISOString(),
  completed: true,
  completedAt: new Date(2026, 6, 28, 10).toISOString(),
  points: 10,
  category: "cleaning",
  recurring: "weekly",
  recurrenceSeriesId: "weekly-series",
};
const nextRecurring: Chore = {
  ...recurring,
  id: "next-monday",
  dueDate: new Date(2026, 7, 3, 23, 59).toISOString(),
  completed: false,
  completedAt: undefined,
  occurrenceIndex: 1,
};
const items = deriveCalendarItems(
  {
    chores: [oneOff, recurring, nextRecurring],
    shoppingItems: [],
    shoppingLists: [],
    expenses: [],
    roommates: members,
    currentUserId: "a",
    householdId: "home-a",
  },
  new Date(2026, 6, 27),
  new Date(2026, 7, 5),
);
const oneOffItems = items.filter((item) => item.sourceId === "one");
assert(oneOffItems.length === 1 && oneOffItems[0].completed === true, "a completed one-off must remain on its completion date");
assert(oneOffItems[0].date === "2026-07-29", "completed history must use the completion day");
const recurringItems = items.filter((item) => item.type === "chore" && item.title === "Recurring");
assert(recurringItems.length === 2, "calendar must show only durable recurring occurrence records");
assert(recurringItems[0].completed === true, "stored recurring occurrence must retain completion");
assert(recurringItems[1].completed === false, "explicit future occurrence must remain unchecked");
assert(new Set(recurringItems.map((item) => item.occurrenceId)).size === 2, "recurring occurrence IDs must remain distinct");

const otherHousehold = deriveCalendarItems(
  {
    chores: [{ ...oneOff, householdId: "home-b" }],
    shoppingItems: [],
    shoppingLists: [],
    expenses: [],
    roommates: members,
    currentUserId: "a",
    householdId: "home-a",
  },
  new Date(2026, 6, 27),
  new Date(2026, 6, 27),
);
assert(otherHousehold.length === 0, "calendar derivation must isolate households");
assert(localDateKey(localCalendarDate("2028-02-29")!) === "2028-02-29", "date-only leap days must remain stable");

// Legacy expense labels must not invent unpaid future IOUs in the calendar.
const expenses = deriveCalendarItems({
  chores: [], shoppingItems: [], shoppingLists: [], roommates: members,
  currentUserId: "a", householdId: "home-a",
  expenses: [{ id: "rent", title: "Rent", date: "2026-07-27", category: "rent", amount: 100, amountCents: 10000,
    paidBy: "a", sharedWith: ["b"], splits: { b: 100 }, settled: true, recurring: "daily" }],
}, new Date(2026, 6, 27), new Date(2026, 7, 5));
assert(expenses.length === 1 && expenses[0].completed === true && expenses[0].isRecurring === false,
  "only the saved expense may appear; legacy recurrence must not fabricate unpaid occurrences");

const partialAndVoid = deriveCalendarItems({
  chores: [], shoppingItems: [], shoppingLists: [], roommates: members,
  currentUserId: "a", householdId: "home-a",
  expenses: [
    { id: "partial", title: "Part paid", date: "2026-07-27", category: "other", amount: 999, amountCents: 601,
      paidBy: "a", sharedWith: ["b"], splits: { b: 6.01 }, allocations: [{ participantId: "b", amountCents: 601 }],
      repaymentCents: { b: 200 }, settled: false, recurring: "monthly" },
    { id: "voided", title: "Voided", date: "2026-07-27", category: "other", amount: 50, amountCents: 5000,
      paidBy: "a", sharedWith: ["b"], splits: { b: 50 }, settled: false, voidedAt: "2026-07-28T12:00:00Z" },
  ],
}, new Date(2026, 6, 27), new Date(2026, 8, 5));
assert(partialAndVoid.length === 1 && partialAndVoid[0].sourceId === "partial", "voided expenses are retained in history but do not appear on the live calendar");
assert(partialAndVoid[0].amountCents === 601, "calendar amounts use authoritative cents rather than stale dollar aliases");
assert(partialAndVoid[0].completed === false, "a partial repayment does not mark the whole expense completed");
assert(partialAndVoid[0].isRecurring === false, "partial repayment records never create projected expense occurrences");

const scheduledShoppingSources = {
  chores: [], expenses: [], roommates: members, currentUserId: "a", householdId: "home-a",
  shoppingLists: [
    { id: "trip", name: "Groceries", plannedDate: "2026-11-25", plannedTime: "15:45" },
    { id: "legacy-trip", name: "Date only", plannedDate: "2026-11-25" },
    { id: "no-trip", name: "Unscheduled" },
  ],
  shoppingItems: [
    { id: "milk", listId: "trip", name: "Milk", quantity: "1", addedBy: "a", completed: false, neededByDate: "2026-11-25", neededByTime: "09:30" },
    { id: "bread", listId: "trip", name: "Bread", quantity: "1", addedBy: "a", completed: false },
    { id: "old", listId: "trip", name: "Old", quantity: "1", addedBy: "a", completed: true, neededByDate: "2026-11-01" },
  ],
};
const shoppingEvents = deriveCalendarItems(scheduledShoppingSources, new Date(2026,10,23), new Date(2026,10,29));
assert(shoppingEvents.length === 3, "only explicitly scheduled shopping in the selected week belongs on the Group calendar");
assert(shoppingEvents.find(item=>item.sourceId==='trip')?.time==='15:45', "the list's chosen calendar time must be retained");
assert(shoppingEvents.find(item=>item.sourceId==='milk')?.time==='09:30', "the item's chosen calendar time must be retained");
assert(shoppingEvents.find(item=>item.sourceId==='legacy-trip')?.time===undefined, "existing date-only lists must stay all-day entries");
assert(shoppingEvents.every(item=>item.date==='2026-11-25'), "choosing a time must never shift the saved shopping calendar day");
const roommateShoppingEvents = deriveCalendarItems({...scheduledShoppingSources,currentUserId:'b'}, new Date(2026,10,23), new Date(2026,10,29));
assert(roommateShoppingEvents.length === shoppingEvents.length, "all members must see shared scheduled shopping, not just its creator");
console.log('Shopping calendar date/time, optional dates, shared visibility, selected-week and legacy all-day tests passed.');

// Future schedules use the shared recurrence/rotation engine without writing chores.
const futureSources = {
  chores: [{ ...recurring, completed: false, completedAt: undefined, scheduledDate: '2026-07-27',
    assignmentMode: 'round-robin' as const, roundRobinParticipantIds: ['a', 'b'], roundRobinAllMembers: false }],
  shoppingItems: [], shoppingLists: [], expenses: [], roommates: members,
  currentUserId: 'a', householdId: 'home-a', timezone: 'America/New_York',
};
const beforeProjection = JSON.stringify(futureSources);
const future = deriveCalendarItems(futureSources, new Date(2026,6,27), new Date(2026,7,31), new Date('2026-07-27T16:00:00Z'));
assert(future.map(item=>item.date).join(',') === '2026-07-27,2026-08-10,2026-08-24', 'weekly rotation must show only this member’s turns, even while the first chore is incomplete');
assert(future.slice(1).every(item=>item.projected && !item.completed), 'future entries must be planned and unchecked');
assert(JSON.stringify(futureSources) === beforeProjection, 'calendar projections must not mutate saved household data');
const memberB = deriveCalendarItems({...futureSources,currentUserId:'b'},new Date(2026,6,27),new Date(2026,7,31),new Date('2026-07-27T16:00:00Z'));
assert(memberB.map(item=>item.date).join(',') === '2026-08-03,2026-08-17,2026-08-31', 'a series currently assigned to someone else must still project this member’s turns');
for (const [recurrence, expected] of [['daily',7],['everyOtherDay',4],['everyThreeDays',3],['weekly',1],['biweekly',1]] as const) {
 const events=deriveCalendarItems({...futureSources,chores:[{...futureSources.chores[0],recurring:recurrence,assignmentMode:'specific-person',assignedTo:'a'}]},new Date(2026,6,27),new Date(2026,7,2),new Date('2026-07-27T16:00:00Z'));
 assert(events.length===expected,`${recurrence} must fill the visible week`);
}
const monthly=deriveCalendarItems({...futureSources,chores:[{...recurring,completed:false,completedAt:undefined,assignmentMode:'specific-person',scheduledDate:'2028-01-31',initialScheduledDate:'2028-01-31',monthlyAnchorDay:31,recurring:'monthly'}]},new Date(2028,0,31),new Date(2028,2,31),new Date('2028-01-31T16:00:00Z'));
assert(monthly.map(item=>item.date).join(',')==='2028-01-31,2028-02-29,2028-03-31','monthly recurrence must preserve its month-end anchor across leap February');
const stopped=deriveCalendarItems({...futureSources,chores:[{...futureSources.chores[0],excludedOccurrenceDates:['2026-08-10'],recurrenceEndsOn:'2026-08-24'}]},new Date(2026,6,27),new Date(2026,7,31),new Date('2026-07-27T16:00:00Z'));
assert(stopped.length===1,'excluded dates and stopped recurrences must not reappear');
const explicit=deriveCalendarItems({...futureSources,chores:[...futureSources.chores,{...nextRecurring,scheduledDate:'2026-08-03',assignedTo:'a'}]},new Date(2026,7,3),new Date(2026,7,3),new Date('2026-07-27T16:00:00Z'));
assert(explicit.length===1 && !explicit[0].projected,'stored future assignments must override predictions without duplicates');
console.log('Future calendar rotation, all recurrence intervals, month-end anchors, exclusions, stored overrides and read-only projection tests passed.');

const definition=canonicalDefinition(futureSources.chores);
const defined=deriveCalendarItems({...futureSources,chores:[{...futureSources.chores[0],choreDefinitionId:definition.id,choreDefinition:definition}]},new Date(2026,6,27),new Date(2026,7,31),new Date('2026-07-27T16:00:00Z'));
assert(defined.map(item=>item.date).join(',')===future.map(item=>item.date).join(','),'definition-backed pending recurrences must project the full planned rotation too');

const corruptCompletion = { ...oneOff, completedAt: "invalid-cache-timestamp" };
const safeLegacyCalendar = deriveCalendarItems({ chores: [corruptCompletion], expenses: [], shoppingItems: [], shoppingLists: [], roommates: members, currentUserId: "a", householdId: "home-a", timezone: "America/New_York" }, new Date(2026, 6, 1), new Date(2026, 6, 31), new Date(2026, 6, 29));
assert(Array.isArray(safeLegacyCalendar), "an invalid cached completion timestamp cannot crash calendar derivation before display retention is applied");
