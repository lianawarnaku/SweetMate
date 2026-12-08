import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { SaveFeedbackStore, saveRequest } from "./saveFeedback.ts";
import {
  applyChoreRowEvent,
  planChoreSync,
  sameChoreWrite,
} from "./choreSync.ts";
import { choreToRow, rowToChore } from "./choreRow.ts";
import { activeChores, isRecentlyCompleted } from "./choreLifecycle.ts";
import { currentHouseholdWeekChores } from "./groupChores.ts";
import { choreCompletionTransition } from "./choreCompletion.ts";
import { materializeRecurringOccurrences } from "./choreOccurrences.ts";
import { sharedSnapshotFingerprint, withoutNormalizedCollections } from "./householdStatePayload.ts";
import type { Chore } from "../context/AppContext.ts";
const source = ts.createSourceFile(
  "AppContext.tsx",
  readFileSync("context/AppContext.tsx", "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const callbacks: Record<string, string> = {};
const names = [
  "setChoreCompleted",
  "persistSharedSnapshot",
  "persistChoreChanges",
];
function visit(node: ts.Node) {
  if (
    ts.isVariableDeclaration(node) &&
    names.includes(node.name.getText(source)) &&
    node.initializer &&
    ts.isCallExpression(node.initializer)
  )
    callbacks[node.name.getText(source)] =
      node.initializer.arguments[0].getText(source);
  ts.forEachChild(node, visit);
}
visit(source);
assert.equal(Object.keys(callbacks).length, names.length);
const base: Chore = {
  id: "chore",
  householdId: "home",
  creatorId: "actor",
  title: "Counter",
  assignedTo: "actor",
  assignmentMode: "specific-person",
  dueDate: "2026-11-27T23:00:00Z",
  points: 5,
  category: "other",
  completed: false,
  createdAt: "2026-11-01T12:00:00Z",
  updatedAt: "2026-11-01T12:00:00Z",
};
function fixture() {
  const feedback = new SaveFeedbackStore();
  feedback.setScope("actor:home");
  const choresRef = { current: [{ ...base }] },
    roommatesRef = {
      current: [
        { id: "actor", points: 10, weeklyPoints: 10 },
        { id: "peer", points: 0, weeklyPoints: 0 },
      ],
    };
  const server = new Map([[base.id, choreToRow(base)!]]),
    writes: any[] = [];
  let mode = "pass",
    release: (() => void) | undefined,
    completed = 0;
  let savedState: any;
  const bindings: any = {
    exports: {},
    Map,
    Set,
    Date,
    Promise,
    Error,
    session: { user: { id: "actor" } },
    currentUserId: "actor",
    householdId: "home",
    cloudReady: true,
    normalizedCollectionsReady: true,
    normalizedSnapshotReadyRef: {current:true},
    activeUserIdRef: { current: "actor" },
    activeSetupHouseholdRef: { current: "home" },
    applyingChartRef: { current: false },
    choresTableReadyRef: { current: true },
    persistedChoreRowsRef: { current: new Map(server) },
    uncertainChoreWritesRef: { current: new Set() },
    chorePersistenceQueueRef: { current: Promise.resolve() },
    choresRef,
    roommatesRef,
    choreWriteFlightRef: {current:null},
    sharedSnapshotFlightRef: {current:null},
    sharedSnapshotAckRef: { current: { scope: "", payload: "", uncertain: false } },
    latestSharedStateRef: {
      current: { roommates: roommatesRef.current, chores: choresRef.current },
    },
    activeSweet: {},
    isHost: true,
    roommates: roommatesRef.current,
    resolvedHouseholdTimezone: "UTC",
    permissionsForChore: () => ({ canComplete: true }),
    isActiveSweetMember: () => true,
    logChorePermissionCheck: () => {},
    reportSupabaseError: () => {},
    reportRuntimeError: () => {},
    track: { choreCompleted: () => completed++, choreUndone: () => {} },
    choreNow: () => new Date("2026-11-27T16:00:00.000Z"),
    removeMappedReminderIfPresent: async () => {},
    choreToRow,
    rowToChore,
    applyChoreRowEvent,
    planChoreSync,
    sameChoreWrite,
    choreCompletionTransition,
    materializeRecurringOccurrences,
    sharedSnapshotFingerprint,
    withoutNormalizedCollections,
    saveFeedback: feedback,
    saveRequest,
    pendingOperations: undefined,
    setChores: (rows: Chore[]) => {
      choresRef.current = rows;
    },
    setRoommates: (rows: any[]) => {
      roommatesRef.current = rows;
    },
    fetchAllRowsByIds: async (ids: string[]) => ({
      data: ids.map((id) => server.get(id)).filter(Boolean),
      error: null,
    }),
    supabase: {
      from: (table: string) => ({
        upsert: (rows: any) => {
          const request = (async () => {
            const payload = JSON.parse(JSON.stringify(rows));
            writes.push({ table, payload });
            if ((mode === "pause" && table === "chores") || (mode === "pause-snapshot" && table === "household_states"))
              await new Promise<void>((done) => {
                release = done;
              });
            if (mode === "offline") return { error: { code: "offline" } };
            if (table === "chores")
              for (const row of payload) server.set(row.id, row);
            else savedState = payload.state;
            if (mode === "lost-ack" && table === "chores") {
              mode = "pass";
              return { error: { code: "ack_lost" } };
            }
            return { error: null };
          })();
          return Object.assign(request, { abortSignal: () => request });
        },
        delete: () => ({
          eq: () => ({
            in: () =>
              Object.assign(Promise.resolve({ error: null }), {
                abortSignal() {
                  return this;
                },
              }),
          }),
        }),
      }),
    },
  };
  const compiled = ts.transpileModule(
    Object.entries(callbacks)
      .map(([name, callback]) => `exports.${name}=${callback};`)
      .join("\n"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  runInNewContext(compiled, bindings);
  Object.assign(bindings, bindings.exports);
  return {
    ...bindings.exports,
    feedback,
    choresRef,
    roommatesRef,
    server,
    writes,
    bindings,
    get completed() {
      return completed;
    },
    get savedState() {
      return savedState;
    },
    mode: (value: string) => {
      mode = value;
    },
    release: () => release?.(),
  };
}
const tick = async () => {
  for (let i = 0; i < 35; i++) await Promise.resolve();
};
{
  const f = fixture();
  f.mode("offline");
  f.setChoreCompleted("chore", true);
  assert.equal(
    f.choresRef.current[0].completed,
    true,
    "checkmark changes before acknowledgement",
  );
  assert.equal(f.roommatesRef.current[0].points, 15);
  await assert.rejects(f.persistChoreChanges());
  await tick();
  assert(
    f.feedback
      .getSnapshot()
      .issues.some((issue: any) => issue.phase === "failed"),
  );
  f.mode("pass");
  await f.feedback.retry("actor:home");
  await tick();
  assert.equal(f.server.get("chore")?.completed, true);
  assert.equal(f.savedState.roommates[0].points, 15);
  assert.equal(
    f.completed,
    1,
    "retry cannot replay completion analytics or award points again",
  );
  assert.equal(f.choresRef.current.length, 1);
  assert.equal(f.feedback.getSnapshot().issues.length, 0);
  f.mode("lost-ack");
  f.setChoreCompleted("chore", false);
  await assert.rejects(f.persistChoreChanges());
  assert.equal(f.server.get("chore")?.completed, false);
  f.mode("pass");
  f.setChoreCompleted("chore", true);
  await f.persistChoreChanges();
  await tick();
  assert.equal(
    f.server.get("chore")?.completed,
    true,
    "an undo of an uncertain write must save even if it matches the older baseline",
  );
  assert.equal(f.roommatesRef.current[0].points, 15);
}
{
  const f = fixture();
  f.mode("pause");
  f.setChoreCompleted("chore", true);
  const older = f.persistChoreChanges();
  await tick();
  f.setChoreCompleted("chore", false);
  const newer = f.persistChoreChanges();
  f.mode("pass");
  f.release();
  await older;
  assert.equal(
    f.choresRef.current[0].completed,
    false,
    "same-millisecond stale acknowledgement must not re-check the latest undo",
  );
  await newer;
  await tick();
  assert.equal(f.server.get("chore")?.completed, false);
  assert.equal(f.roommatesRef.current[0].points, 10);
}
{
  const f = fixture();
  f.mode("pause");
  f.setChoreCompleted("chore", true);
  const save = f.persistChoreChanges().catch((error: unknown) => error);
  await tick();
  f.bindings.activeSetupHouseholdRef.current = "other";
  f.choresRef.current = [];
  f.feedback.setScope("actor:other");
  f.mode("pass");
  f.release();
  await save;
  assert.equal(f.choresRef.current.length, 0);
  assert.equal(f.feedback.getSnapshot().issues.length, 0);
}
console.log(
  "Actual chore callbacks pass immediate checks, failed-save retry without duplicate points, lost acknowledgement, rapid check/undo and household switching.",
);

{
  const f = fixture();
  const batches: any[] = [];
  f.bindings.pendingOperations = { submitBatch: async (steps: any[], scope: string) => {
    batches.push(JSON.parse(JSON.stringify({steps,scope})));
    throw new Error("offline after staging");
  } };
  f.setChoreCompleted("chore", true, "peer");
  assert.equal(f.choresRef.current[0].completed, false, "another actor cannot be credited through this callback");
  f.setChoreCompleted("chore", true, "actor");
  assert.equal(f.choresRef.current[0].completed, true);
  assert.equal(f.roommatesRef.current[0].points, 40);
  assert.equal(batches[0].steps[1].body.state.roommates[0].points, 40, "pickup bonus is included before the batch is staged");
  assert.equal(batches[0].steps[0].body[0].completed, true);
  f.setChoreCompleted("chore", true, "actor");
  assert.equal(batches.length, 1, "repeated intent does not stage another reward");
  f.setChoreCompleted("chore", false);
  f.setChoreCompleted("chore", true);
  assert.deepEqual(batches.map(batch => batch.steps[0].body.find((row: any) => row.id === "chore").completion_revision), [1, 2, 3], "the actual completion callback journals each rapid complete/undo intent with its successive version");
  await tick();
}
console.log("Pickup completion stages its full reward atomically and refuses repeated or wrong-actor credit");

// Pre-migration characterization, not a server concurrency acceptance test. Execute
// the real completion callback on two disconnected views of the same household.
// Apply captured requests with collection-upsert / whole-state replacement
// semantics without server accounting triggers. The fixed path is exercised in
// scripts/chores/test-points-concurrency.mjs using real independent SQL sessions.
for (const order of [[0, 1], [1, 0]]) {
  const clients = [fixture(), fixture()];
  const second: Chore = { ...base, id: "second", assignedTo: "peer", points: 7 };
  const initial = materializeRecurringOccurrences([base, second], new Date("2026-11-27T16:00:00.000Z"), "2026-11-27T16:00:00.000Z", "UTC", ["actor", "peer"]);
  const rows = new Map(initial.map(chore => [chore.id, choreToRow(chore)!]));
  const batches: any[][] = [];
  for (const [index, client] of clients.entries()) {
    client.choresRef.current = initial.map(chore => ({ ...chore }));
    client.bindings.persistedChoreRowsRef.current = new Map(rows);
    const actor = index === 0 ? "actor" : "peer";
    client.bindings.currentUserId = actor;
    client.bindings.session = { user: { id: actor } };
    client.bindings.pendingOperations = {
      submitBatch: async (steps: any[]) => {
        batches[index] = JSON.parse(JSON.stringify(steps));
        return { status: 200 };
      },
    };
    client.setChoreCompleted(index === 0 ? "chore" : "second", true);
  }
  assert.equal(batches[0][0].body.length, 1);
  assert.equal(batches[1][0].body.length, 1);
  let state: any;
  const receipts = new Set<number>();
  function commit(index: number) {
    if (receipts.has(index)) return;
    for (const step of batches[index]) {
      if (step.name === "chores") {
        for (const row of step.body) rows.set(row.id, row);
      } else if (step.name === "household_states") state = step.body.state;
      else assert.fail(`Unexpected collection ${step.name}`);
    }
    receipts.add(index);
  }
  order.forEach(commit);
  assert([...rows.values()].every(row => row.completed), "both independent chore writes survive");
  const balances = Object.fromEntries(state.roommates.map((member: any) => [member.id, member.points]));
  assert.notDeepEqual(balances, { actor: 15, peer: 7 }, "KNOWN BUG: the last snapshot loses a different member's reward");
  assert.deepEqual(balances, order[1] === 1 ? { actor: 10, peer: 7 } : { actor: 15, peer: 0 });
  const saved = JSON.stringify(state);
  order.forEach(commit);
  assert.equal(JSON.stringify(state), saved, "operation receipts prevent replay but cannot recover a lost independent reward");
  await tick();
}
console.log("Pre-migration race reproduced in both write orders; real server accounting coverage is in scripts/chores/test-points-concurrency.mjs.");

{
 const f=fixture();f.bindings.pendingOperations={};
 f.bindings.saveRequest=()=>assert.fail("journal queue wait must not have an outer network timeout");
 f.mode("pause-snapshot");
 const first=f.persistSharedSnapshot();await tick();
 const repeats=Array.from({length:100},()=>f.persistSharedSnapshot());
 assert.equal(f.writes.length,1,"100 renders while saving must share one write");
 f.bindings.latestSharedStateRef.current={homeProfile:{housingType:"suite"},roommates:f.roommatesRef.current,chores:f.choresRef.current};
 f.mode("pass");f.release();await Promise.all([first,...repeats]);
 assert.equal(f.writes.length,2,"a real newer change is saved once after the first acknowledgement");
 assert.equal(f.savedState.homeProfile.housingType,"suite");
 f.bindings.latestSharedStateRef.current={roommates:f.roommatesRef.current,homeProfile:{housingType:"suite"},chores:f.choresRef.current};
 await f.persistSharedSnapshot();
 assert.equal(f.writes.length,2,"database JSON key ordering does not generate another snapshot save");
 assert.equal(f.feedback.getSnapshot().issues.length,0,"acknowledged snapshots leave no warning");
}
console.log("Household snapshot storms coalesce, journal waits do not falsely time out, and real newer changes remain saved.");

{
 const f=fixture();f.bindings.pendingOperations={};f.bindings.saveRequest=()=>assert.fail("queued chore writes must not have an outer timeout");
 f.mode("pause");f.choresRef.current=[{...base,title:"First edit",updatedAt:"2026-11-27T17:00:00Z"}];
 const first=f.persistChoreChanges();await tick();const second=f.persistChoreChanges();
 assert.equal(f.writes.length,1,"overlapping chore saves share one flight");
 f.choresRef.current=[{...base,title:"Newest edit",updatedAt:"2026-11-27T18:00:00Z"}];
 f.mode("pass");f.release();await Promise.all([first,second]);
 assert.equal(f.server.get("chore")?.title,"Newest edit","the newest chore edit is saved after acknowledgement");
 assert.equal(f.feedback.getSnapshot().issues.length,0);
}

// Execute Group's actual checkbox callback against the actual shared completion
// callback, then inspect the selectors used by both tabs.
{
 const groupSource = ts.createSourceFile("group.tsx", readFileSync("app/(tabs)/group.tsx", "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
 let groupCallback = "";
 const find = (node: ts.Node) => { if (ts.isVariableDeclaration(node) && node.name.getText(groupSource) === "handleChorePress") groupCallback = node.initializer!.getText(groupSource); ts.forEachChild(node, find); };
 find(groupSource); assert(groupCallback);
 const f = fixture(); f.bindings.cloudReady = false;
 f.setChoreCompleted(base.id, true);
 assert(isRecentlyCompleted(f.choresRef.current[0], new Date("2026-11-27T16:00:00Z")));
 const bindings: any = { exports: {}, chores: f.choresRef.current, currentUserId: "actor", householdId: "home", activeSweet: {}, isHost: true, permissionsForChore: () => ({ canComplete: true }), logChorePermissionCheck: () => {}, isActiveSweetMember: () => true, setChoreCompleted: f.setChoreCompleted, Haptics: { impactAsync: async () => {}, ImpactFeedbackStyle: { Light: "light" } } };
 runInNewContext(ts.transpileModule(`exports.press = ${groupCallback}`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, bindings);
 bindings.exports.press(base.id);
 const restored = f.choresRef.current.find((row: Chore) => row.id === base.id)!;
 assert.equal(restored.completed, false); assert.equal(restored.completedAt, undefined); assert.equal(restored.completedByUserId, undefined);
 assert.equal(restored.completionRevision, 2);
 const now = new Date("2026-11-27T16:00:00Z");
 assert.equal(activeChores(f.choresRef.current, now, "UTC").filter(row => !row.completed).length, 1, "Group undo restores the same personal active chore");
 assert.equal(currentHouseholdWeekChores(f.choresRef.current, "home", now, "UTC").filter(row => !row.completed).length, 1, "both tabs agree on the unchecked occurrence");
 assert.equal(f.roommatesRef.current[0].points, 10, "undo reverses the original reward once");
 await tick();
}
