import assert from "node:assert/strict";
import { DurableOperations, operationStorageKey, type OperationRequest, type PendingOperation } from "./durableOperations.ts";
import { browserJournalCoordination } from "./journalCoordination.ts";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { ExpenseSync } from "./expenseSync.ts";

const values = new Map<string, string>();
const storage = {
  getItem: async (key: string) => values.get(key) ?? null,
  setItem: async (key: string, value: string) => { await Promise.resolve(); values.set(key, value); },
};
const request = (id: string, revision = 1, completed = true): OperationRequest => ({ name: "chores", method: "POST", rpc: false, body: [{ id, completed, completion_revision: revision }], query: [], prefer: "resolution=merge-duplicates", accept: "" });
let seq = 0;
if (typeof navigator !== "undefined" && navigator.locks) {
  // Node's actual Web Locks implementation, not a mocked mutex. Browser storage
  // event delivery is separate; disk is shared here across independent engines.
  const coordination = { exclusive: browserJournalCoordination().exclusive };
  const receipts = new Map<string, unknown>();
  let release!: () => void, started!: () => void;
  const stalled = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  let first = true, commits = 0;
  const send = async (op: PendingOperation) => {
    if (first) { first = false; started(); await stalled; }
    if (!receipts.has(op.id)) { commits++; receipts.set(op.id, op.request.body); }
    return { status: 200, data: receipts.get(op.id) };
  };
  const engine = () => new DurableOperations({ userId: "tabs", storage, coordination, makeId: () => `tabs-${++seq}`, changed: () => {}, send });
  const a = engine(), b = engine();
  const one = await a.prepare(request("one"), "tabs:home");
  const sendingOne = one.send(); await entered;
  const two = await b.prepare(request("two"), "tabs:home");
  const sendingTwo = two.send();
  const three = await a.prepare(request("three"), "tabs:home");
  assert.deepEqual(JSON.parse(values.get(operationStorageKey("tabs"))!).operations.map((op: PendingOperation) => (op.request.body as any)[0].id), ["one", "two", "three"], "another tab can append durably while the network lock is occupied");
  const sendingThree = three.send();
  release();
  const results = await Promise.all([sendingOne, sendingTwo, sendingThree]);
  assert.deepEqual(results.map(result => (result.data as any)[0].id), ["one", "two", "three"], "a tab whose job was drained by its peer gets the exact stable receipt");
  assert.equal(commits, 3);
  assert.equal(JSON.parse(values.get(operationStorageKey("tabs"))!).operations.length, 0);
  a.dispose(); b.dispose();
  const reopened = engine(); await reopened.initialize(); assert.equal(commits, 3); reopened.dispose();
  const expenseReceipts = new Map<string, { id: string; deleted: boolean; expense: null }>();
  let expenseOffline = true;
  const expense = () => new ExpenseSync({ householdId: "home", userId: "tabs", storage, coordination,
    makeOperationId: () => `expense-${++seq}`, fetch: async () => [], onRows: () => {}, onState: () => {},
    mutate: async op => {
      if (expenseOffline) throw Error("offline");
      if (!expenseReceipts.has(op.operationId)) expenseReceipts.set(op.operationId, { id: op.expenseId, deleted: true, expense: null });
      return expenseReceipts.get(op.operationId)!;
    },
  });
  const ea = expense(), eb = expense(); await Promise.all([ea.initialize(), eb.initialize()]);
  const offlineExpenses = await Promise.allSettled([ea.submit("delete", "disposable-one"), eb.submit("delete", "disposable-two")]);
  assert(offlineExpenses.every(outcome => outcome.status === "rejected"));
  assert.equal(JSON.parse(values.get(ea.storageKey)!).operations.length, 2, "the separate financial outbox must also preserve both tabs' pending commands");
  expenseOffline = false; await Promise.all([ea.retry(), eb.retry()]);
  assert.equal(expenseReceipts.size, 2);
  assert.equal(JSON.parse(values.get(ea.storageKey)!).operations.length, 0);
  ea.dispose(); eb.dispose();
  console.log("Separate expense outbox passes concurrent offline staging and peer recovery with two independent engines under real Web Locks.");
  console.log("Real Web Locks pass two-engine stalled-network appends, independent drains, exact peer receipts and restart without lost/duplicate commands.");
} else console.log("SKIP native Web Locks integration: this Node runtime lacks navigator.locks; unsupported browsers fail closed.");

values.clear();
const conflict = { status: 409, data: { code: "PT409", details: "SM_CHORE_CONFLICT", message: "Refresh before trying again" } };
const sent: string[] = [];
const make = () => new DurableOperations({ userId: "conflicts", storage, makeId: () => `conflict-${++seq}`, changed: () => {}, send: async op => {
  const row = (op.request.body as any)[0]; sent.push(`${row.id}:${row.completion_revision}`);
  return row.id === "a" && row.completion_revision === 1 ? conflict : { status: 200, data: row };
} });
const a = make();
const old = await a.prepare(request("a", 1), "conflicts:home");
const dependent = await a.prepare(request("a", 2, false), "conflicts:home");
const unrelated = await a.prepare(request("b"), "conflicts:home");
assert.equal((await old.send()).status, 409);
assert.equal((await dependent.send()).status, 409);
assert.equal((await unrelated.send()).status, 200);
assert.deepEqual(sent, ["a:1", "b:1"], "conflicting follow-up intent must not be rebased or sent");
a.dispose();
const reopened = make(); await reopened.initialize(); await reopened.retry(true);
assert.deepEqual(sent, ["a:1", "b:1"], "Retry and reopen must not replay conflicting intents");
const chosenAfterRefresh = await reopened.prepare(request("a", 4), "conflicts:home");
assert.equal((await chosenAfterRefresh.send()).status, 200);
assert.equal(reopened.pending.length, 0);
const journal = JSON.parse(values.get(operationStorageKey("conflicts"))!);
assert.equal(journal.operations.length, 2, "superseded rejection receipts remain on disk so another tab cannot replay them as new work");
assert(journal.operations.every((op: PendingOperation) => op.conflict && op.resolved && op.response?.status === 409));
reopened.dispose();
console.log("Conflicts preserve rejected intent, stop dependent replay, allow unrelated work, survive restart and retain reviewed rejection receipts.");

const mutable = request("original");
let captured: unknown;
const capture = new DurableOperations({ userId: "capture", storage, makeId: () => "capture-id", changed: () => {}, send: async op => { captured = op.request.body; return { status: 200, data: null }; } });
const preparing = capture.prepare(mutable, "capture:home");
(mutable.body as any)[0].id = "mutated-after-action";
await (await preparing).send();
assert.equal((captured as any)[0].id, "original", "lock waits cannot change action-time journal content");
capture.dispose();
const malformed = JSON.stringify({ version: 1, operations: [{ id: "bad", scope: "broken:home", fingerprint: "x", request: request("bad"), rejected: true, resolved: "yes" }] });
values.set(operationStorageKey("broken"), malformed);
const broken = new DurableOperations({ userId: "broken", storage, makeId: () => "unused", changed: () => {}, send: async () => { throw Error("must not send malformed data"); } });
await assert.rejects(broken.initialize(), /could not be read/);
assert.equal(values.get(operationStorageKey("broken")), malformed);
broken.dispose();

const browserExports: any = {};
let storageListener: ((event: { key: string | null }) => void) | undefined;
runInNewContext(ts.transpileModule(readFileSync("lib/journalCoordination.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
  exports: browserExports,
  window: { addEventListener: (_name: string, fn: any) => { storageListener = fn; }, removeEventListener: () => { storageListener = undefined; } },
});
const unsupported = browserExports.browserJournalCoordination();
let unsafeWork = false;
await assert.rejects(unsupported.exclusive("test", async () => { unsafeWork = true; }), /cannot safely coordinate/);
assert.equal(unsafeWork, false, "unsupported browsers must not fall back to an unsafe single-tab writer");
let refreshes = 0;
const unsubscribe = unsupported.subscribe(operationStorageKey("a"), () => refreshes++);
storageListener!({ key: operationStorageKey("b") }); assert.equal(refreshes, 0);
storageListener!({ key: operationStorageKey("a") }); assert.equal(refreshes, 1);
storageListener!({ key: null }); assert.equal(refreshes, 2);
unsubscribe(); assert.equal(storageListener, undefined);
console.log("Unsupported-browser refusal, account-scoped storage notifications and listener cleanup passed.");
