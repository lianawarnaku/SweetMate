import { strict as assert } from "node:assert";
import {
  buildHouseholdSetupChores,
  setupCustomTaskId,
} from "./householdSetupChores.ts";
import {
  buildHouseholdChart,
  materializeApprovedChart,
  pointsForDifficulty,
} from "./choreChart.ts";

const householdId = "household";
const selected = [
  "bathroom:Toilet",
  "bedroom:Bed linens",
  "kitchen:Trash can",
  "kitchen:Dishwasher",
  "other:Plants",
];
const base = buildHouseholdSetupChores({
  householdId,
  housingType: "apartment",
  items: selected,
  roomCounts: { bathroom: 2, bedroom: 3 },
});
assert.equal(
  base.generatedTasks.filter((task) => task.title.startsWith("Clean toilet"))
    .length,
  2,
);
assert.equal(
  base.generatedTasks.filter((task) =>
    task.title.startsWith("Change bed linens"),
  ).length,
  3,
  "setup must retain every selected bedroom in both the preview and saved chart",
);
assert.deepEqual(
  base.unsupportedItems,
  ["Plants"],
  "unmapped custom items must be shown as needing an explicit chore",
);
const removedId = base.generatedTasks.find(
  (task) => task.title === "Clean toilet (Bathroom 1)",
)!.id;
const trashId = base.generatedTasks.find(
  (task) => task.title === "Empty kitchen trash",
)!.id;
const plan = buildHouseholdSetupChores({
  householdId,
  housingType: "apartment",
  items: selected,
  roomCounts: { bathroom: 2, bedroom: 3 },
  itemDifficulties: [{ category: "bathroom", item: "Toilet", difficulty: 1 }],
  removedGeneratedKeys: [removedId],
  recurrenceOverrides: { [trashId]: "biweekly" },
  customChores: ["Wash towels", "  wash   towels  ", "Water plants"],
  customChoreSettings: {
    "Wash towels": {
      category: "laundry",
      recurrence: "everyThreeDays",
      points: 25,
    },
    "  wash   towels  ": {
      category: "laundry",
      recurrence: "everyThreeDays",
      points: 25,
    },
    "Water plants": { category: "other", recurrence: "weekly", points: 5 },
  },
});
assert.ok(
  !plan.tasks.some((task) => task.id === removedId),
  "removed preview tasks must not reappear on initial creation",
);
assert.equal(
  plan.tasks.find((task) => task.id === trashId)?.frequency,
  "biweekly",
  "a manual recurrence choice must survive preview-to-chart conversion",
);
assert.equal(
  plan.generatedTasks.find((task) => task.title.startsWith("Clean toilet"))
    ?.difficulty,
  1,
  "saved household weights must affect setup before creating any chores",
);
assert.equal(
  plan.customTasks.length,
  2,
  "stable normalized custom IDs must deduplicate resumed setup chores",
);
assert.equal(
  setupCustomTaskId(householdId, "Wash towels"),
  setupCustomTaskId(householdId, " wash  towels "),
);
assert.notEqual(
  setupCustomTaskId(householdId, "Wash towels"),
  setupCustomTaskId("another-household", "Wash towels"),
);
const laundryTask = plan.tasks.find(
  (task) => task.id === setupCustomTaskId(householdId, "Wash towels"),
)!;
assert.equal(
  laundryTask.itemCategory,
  "laundry",
  "setup custom categories must survive future planner generation",
);
assert.equal(laundryTask.frequency, "everyThreeDays");
assert.equal(laundryTask.difficulty, 4);

const now = new Date("2026-03-07T23:30:00.000Z");
const timezone = "America/New_York";
const members = [{ id: "a" }, { id: "b" }];
const preferences = [
  { householdId, memberId: "a", key: "morning", value: 100 },
  { householdId, memberId: "a", key: "night", value: 0 },
  { householdId, memberId: "b", key: "morning", value: 0 },
  { householdId, memberId: "b", key: "night", value: 100 },
];
const payload = buildHouseholdChart({
  householdId,
  tasks: plan.tasks,
  members,
  preferences,
  chores: [],
  now,
  timezone,
});
const created = materializeApprovedChart({
  payload,
  chores: [],
  members,
  householdId,
  chartId: `setup:${householdId}`,
  creatorId: "a",
  now,
  timezone,
});
assert.equal(created.length, plan.tasks.length);
assert.ok(
  created.some((chore) => chore.assignedTo === "b"),
  "setup must balance available members instead of assigning every chore to its creator",
);
assert.ok(
  created.every(
    (chore) =>
      chore.assignmentMode === "round-robin" &&
      chore.roundRobinAllMembers &&
      chore.roundRobinParticipantIds?.length === 2,
  ),
  "initial setup chores must rotate among eligible roommates every occurrence",
);
for (const task of plan.tasks) {
  const chore = created.find((entry) => entry.sourceKey === task.id)!;
  assert.ok(
    chore,
    `preview task ${task.id} must have exactly one created series`,
  );
  assert.equal(chore.points, pointsForDifficulty(task.difficulty));
  assert.equal(chore.recurring, task.frequency);
}
const createdLaundry = created.find(
  (chore) => chore.sourceKey === laundryTask.id,
)!;
assert.equal(createdLaundry.category, "laundry");
assert.equal(createdLaundry.points, 25);
assert.equal(createdLaundry.scheduledDate, "2026-03-10");
const morning = created.find((chore) => chore.timeOfDay === "morning")!;
assert.equal(morning.scheduledDate, "2026-03-08");
assert.equal(
  morning.dueDate,
  "2026-03-08T13:00:00.000Z",
  "initial household due dates must honor DST and morning task timing",
);
const resumed = materializeApprovedChart({
  payload,
  chores: [],
  members,
  householdId,
  chartId: `setup:${householdId}`,
  creatorId: "a",
  now,
  timezone,
});
assert.deepEqual(
  resumed.map((chore) => chore.id),
  created.map((chore) => chore.id),
  "a repeated setup submission must retain stable chore identities",
);
console.log("Household setup chore pipeline tests passed");

const editedSetup = buildHouseholdSetupChores({
  householdId, housingType: "apartment", items: selected,
  roomCounts: { bathroom: 2, bedroom: 3 },
  generatedTaskOverrides: { [removedId]: { title: "Edited toilet chore", difficulty: 2 } },
  recurrenceOverrides: { [removedId]: "monthly" },
});
assert.equal(editedSetup.generatedTasks.find((task) => task.id === removedId)?.title, "Edited toilet chore");
assert.equal(editedSetup.generatedTasks.find((task) => task.id === removedId)?.difficulty, 2);
assert.equal(editedSetup.generatedTasks.find((task) => task.id === removedId)?.frequency, "monthly", "reopening setup must retain planner edits");

// Per-bathroom users survive setup, planner regeneration and recurrence.
const bathMembers = ["a", "b", "c", "d", "e", "f"].map(id => ({ id }));
const bathProfile = {
  housingType: "apartment" as const, items: ["bathroom:Toilet", "bathroom:Sink"], additionalChores: [],
  roomCounts: { bathroom: 2 }, bathroomUsers: { "bathroom-1": ["a","b","c"], "bathroom-2": ["d","e","f"] },
};
const bathSetup = buildHouseholdSetupChores({ householdId, ...bathProfile });
const bathChart = buildHouseholdChart({ householdId, tasks: bathSetup.tasks, members: bathMembers, preferences: [], chores: [], now, timezone });
const bathChores = materializeApprovedChart({payload:bathChart,chores:[],members:bathMembers,householdId,chartId:"bathroom-groups",creatorId:"a",now,timezone});
assert(bathChores.every(chore => chore.roundRobinAllMembers === false));
for(const chore of bathChores) {
  const expected = chore.sourceKey!.includes("bathroom-1:") ? ["a","b","c"] : ["d","e","f"];
  assert.deepEqual([...chore.roundRobinParticipantIds!].sort(), expected);
  assert(expected.includes(chore.assignedTo));
}
const {buildConfiguredHouseholdTasks} = await import("./taskGenerator.ts");
assert.deepEqual(buildConfiguredHouseholdTasks(bathProfile), bathSetup.tasks, "planner and setup must derive identical bathroom constraints");
const {materializeRecurringOccurrences} = await import("./choreOccurrences.ts");
const futureBath = materializeRecurringOccurrences(bathChores.map(chore=>({...chore,completed:true,completedAt:chore.dueDate})),new Date("2026-04-30T12:00:00Z"),"2026-04-30T12:00:00Z",timezone,["a","b","c","d","e","f","new-member"]);
assert(futureBath.every(chore=>!chore.assignedTo || (chore.sourceKey!.includes("bathroom-1:")?["a","b","c"]:["d","e","f"]).includes(chore.assignedTo)), "new roommates cannot join a restricted bathroom rotation automatically");
const shared = buildHouseholdSetupChores({householdId,...bathProfile,bathroomUsers:{}});
assert(shared.tasks.every(task=>task.eligibleMemberIds === undefined),"everyone remains the default");
const overlap = buildHouseholdSetupChores({householdId,...bathProfile,bathroomUsers:{"bathroom-1":["a","b"],"bathroom-2":["b","c"]}});
assert(overlap.tasks.every(task=>task.eligibleMemberIds?.includes("b")),"one person may use both bathrooms");
assert.throws(()=>buildHouseholdChart({householdId,tasks:bathSetup.tasks,members:[{id:"outsider"}],preferences:[],chores:[],now,timezone}),/No eligible/);
const pinnedOutside={...bathChart,pinnedAssignments:{[bathSetup.tasks[0].id]:"f"}};
assert.throws(()=>materializeApprovedChart({payload:pinnedOutside,chores:[],members:bathMembers,householdId,chartId:"bad-pin",creatorId:"a",now,timezone}),/eligible/);
console.log("Bathroom groups constrain initial assignment, planner rebuilds and future rotations while supporting overlap and shared bathrooms.");
const {eligibleMemberIdsForTask} = await import("./choreEngine.ts");
const taskForBath1 = bathSetup.tasks.find(task=>task.id.includes("bathroom-1:"))!;
assert.deepEqual(eligibleMemberIdsForTask(taskForBath1.id,bathMembers,{generatedTasks:bathSetup.tasks,excludedAssignments:{[taskForBath1.id]:["a"]}}),["b","c"],"Never-me exclusions still apply inside a bathroom group");
assert.throws(()=>eligibleMemberIdsForTask(taskForBath1.id,bathMembers,{generatedTasks:bathSetup.tasks,excludedAssignments:{[taskForBath1.id]:["a","b","c"]}}),/No eligible/);
const oneUser = buildHouseholdSetupChores({householdId,...bathProfile,bathroomUsers:{"bathroom-1":["a"],"bathroom-2":null}});
const oneUserChart=buildHouseholdChart({householdId,tasks:oneUser.tasks,members:bathMembers,preferences:[],chores:[],now,timezone});
assert(oneUserChart.assignments.find(a=>a.memberId==="a")!.taskIds.some(id=>id.includes("bathroom-1:")),"single-user bathrooms stay with that user automatically");
const named = buildHouseholdSetupChores({householdId,...bathProfile,bathroomNames:{"bathroom-1":"Upstairs"}});
assert(named.tasks.some(task=>task.title.endsWith("(Upstairs)")));
assert.deepEqual(named.tasks.map(task=>task.id),bathSetup.tasks.map(task=>task.id),"renaming a bathroom never changes chore identities");
const single = buildHouseholdSetupChores({householdId,...bathProfile,roomCounts:{bathroom:1}});
assert(single.tasks.every(task=>task.eligibleMemberIds===undefined),"returning to one bathroom restores the existing shared behavior");
