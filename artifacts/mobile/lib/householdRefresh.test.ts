import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { isTransientHouseholdReadError } from "./householdRefresh.ts";

const source = ts.createSourceFile("AppContext.tsx", readFileSync("context/AppContext.tsx", "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let preferencesEffect: ts.Node | undefined, membershipEffect: ts.Node | undefined, readiness: ts.Expression | undefined;
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === "householdPreferencesReady") readiness = node.initializer;
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect") {
    const callback = node.arguments[0];
    if (callback?.getText(source).includes("household-preferences:")) preferencesEffect = callback;
    if (callback?.getText(source).includes("const storedActiveSweetId")) membershipEffect = callback;
  }
  ts.forEachChild(node, visit);
}
visit(source); assert(preferencesEffect); assert(membershipEffect);
assert(readiness);
for (const [user, household, savedScope, expected] of [
  ["avery", "home-a", "avery:home-a", true],
  ["avery", "home-b", "avery:home-a", false],
  ["blake", "home-a", "avery:home-a", false],
  [null, "home-a", "avery:home-a", false],
  ["avery", "home-a", null, false],
] as const) {
  const value = runInNewContext(readiness.getText(source), {
    session: user ? { user: { id: user } } : null, householdId: household, householdPreferencesScope: savedScope,
  });
  assert.equal(value, expected, "established readiness applies only to the same signed-in account and household");
}
const compile = (node: ts.Node) => ts.transpileModule(`exports.effect = ${node.getText(source)};`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

function preferenceFixture(ready = true) {
  let value = ready, error: string | null = null, response: any = { data: { household_complete: true }, error: null };
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const exports: any = {};
  const channel = { on: () => channel, subscribe: () => channel };
  runInNewContext(compile(preferencesEffect!), {
    exports, session: { user: { id: "avery" } }, householdId: "home-a", localPreferencesLoaded: true,
    householdPreferencesScope: ready ? "avery:home-a" : null,
    isTransientHouseholdReadError,
    setHouseholdPreferencesReady: (next: boolean) => { value = next; },
    setHouseholdPreferencesScope: (next: string | null) => { value = next === "avery:home-a"; },
    setHouseholdCompleteState: () => {}, setHouseholdError: (next: string) => { error = next; },
    reportSupabaseError: () => {}, reportRuntimeError: () => {}, console: { warn: () => {} },
    AppState: { addEventListener: () => ({ remove() {} }) },
    supabase: { channel: () => channel, removeChannel: () => {}, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { await gate; return response; } }) }) }) },
  });
  return { run: () => exports.effect(), ready: () => value, error: () => error,
    respond: async (failure?: object) => { response = failure ? { data: null, error: failure } : response; release(); await settle(); } };
}
{
  const f = preferenceFixture(); const cleanup = f.run();
  assert(f.ready(), "a same-household background refresh must not make AuthGate replay launch or unmount the open screen");
  await f.respond(); assert(f.ready()); cleanup();
  assert(f.ready(), "reconnecting a preferences subscription cannot reset established readiness");
}
for (const failure of [{ message: "Network request failed" }, { status: 503, message: "Temporary service restart" }]) {
  const f = preferenceFixture(); f.run(); await f.respond(failure);
  assert(f.ready()); assert.equal(f.error(), null, "a temporary refresh failure must preserve the already restored household");
  const initial = preferenceFixture(false); initial.run(); assert(!initial.ready()); await initial.respond(failure);
  assert(initial.error(), "an initial load failure must still show recovery and cannot unlock a new household");
}
{
  const f = preferenceFixture(); f.run(); await f.respond({ code: "42501", message: "Permission denied" });
  assert(f.error(), "real access denial still blocks household content");
  const initial = preferenceFixture(false); initial.run(); assert(!initial.ready()); await initial.respond(); assert(initial.ready());
}

function membershipFixture({ stage = "success", cold = false, paused = false }: { stage?: string; cold?: boolean; paused?: boolean } = {}) {
  const state: Record<string, any> = { householdId: cold ? null : "home-a", memberships: ["existing"], chores: ["current-checkmark"] };
  const calls: string[] = [], storageReads: string[] = [], exports: any = {};
  const network = { status: 503, message: "Temporary backend outage" }, permission = { status: 403, code: "42501", message: "Permission denied" };
  let batch = 0;
  const generation = { current: 0 };
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const setters = Object.fromEntries([...new Set(membershipEffect!.getText(source).match(/\bset[A-Z]\w+/g))].map(name => [name, (value: any) => {
    calls.push(name); const key = name.slice(3, 4).toLowerCase() + name.slice(4); state[key] = value;
  }]));
  runInNewContext(compile(membershipEffect!), {
    exports, ...setters, isTransientHouseholdReadError,
    session: { user: { id: "avery" } }, householdId: state.householdId,
    membershipAccountRef: { current: cold ? undefined : "avery" }, membershipLoadGenerationRef: generation,
    reportSupabaseError: () => {}, reportRuntimeError: () => {},
    fetchAllRows: async () => { if (paused) await gate; return stage === "membership-network" || stage === "membership-denied"
      ? { data: null, error: stage === "membership-network" ? network : permission }
      : { data: stage === "removed" ? [] : [{ household_id: "home-a", user_id: "avery", role: "owner", joined_at: "2026-12-01" }], error: null }; },
    fetchAllRowsByIds: async () => ++batch === 1
      ? stage === "details-network" ? { data: null, error: network }
        : { data: [{ id: "home-a", name: "Current home", invite_code: "changed-code", timezone: "UTC" }], error: null }
      : { data: [{ household_id: "home-a", user_id: "avery" }], error: null },
    AsyncStorage: { getItem: async (key: string) => { storageReads.push(key); return key === "active" ? "home-a" : JSON.stringify({ chores: ["stale-checkmark"] }); }, setItem: async () => {} },
    activeSweetKey: () => "active", sweetStateKey: () => "cache", sweetDataCacheRef: { current: {} },
    choresRef: { current: [] }, expensesTableReadyRef: { current: true }, restoreCustomTasks: () => {},
    EMPTY_SHOPPING_SYNC_META: {},
  });
  return { run: async () => { exports.effect(); await settle(); }, state, calls, storageReads,
    switchWhileLoading: () => { generation.current++; state.householdId = "home-b"; },
    resume: async () => { release(); await settle(); } };
}
{
  const cold = membershipFixture({ cold: true }); await cold.run();
  assert.equal(cold.state.householdId, "home-a");
  assert(cold.storageReads.includes("cache"), "cold startup can still restore verified household data from the local cache");
  const f = membershipFixture({ paused: true }); await f.run(); f.switchWhileLoading(); await f.resume();
  assert.equal(f.state.householdId, "home-b", "a stale membership response cannot undo an explicit household switch");
}
{
  const f = membershipFixture(); await f.run();
  assert.equal(f.state.householdId, "home-a"); assert.equal(f.state.inviteCode, "changed-code");
  assert.deepEqual(f.state.chores, ["current-checkmark"], "background membership updates cannot rewind the live app to an older disk snapshot");
  assert.equal(f.storageReads.length, 0, "the active in-memory household wins over stale stored selection during refresh");
}
for (const stage of ["membership-network", "details-network"]) {
  const f = membershipFixture({ stage }); await f.run();
  assert.equal(f.state.householdId, "home-a"); assert.deepEqual(f.state.memberships, ["existing"]);
  assert(!f.state.householdError, "transient background errors must not send an existing user into startup recovery");
  const cold = membershipFixture({ stage, cold: true }); await cold.run(); assert(cold.state.householdError);
}
for (const stage of ["removed", "membership-denied"]) {
  const f = membershipFixture({ stage }); await f.run();
  assert.equal(f.state.householdId, null, "verified removal and access denial must still revoke the active household");
}
assert(!isTransientHouseholdReadError({ status: 403, message: "network timeout" }));
assert(!isTransientHouseholdReadError({ code: "42501", message: "offline" }));
assert(!isTransientHouseholdReadError({ code: "PGRST301", message: "JWT expired" }));
assert(!isTransientHouseholdReadError({ message: "Permission denied after network timeout" }));
console.log("Household refresh continuity: background reconnect, temporary outages, live-state preservation, cold-start gating and real access revocation pass");
