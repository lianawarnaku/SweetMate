import assert from "node:assert/strict";
import {
  DurableOperations,
  operationStorageKey,
  type OperationRequest,
  type PendingOperation,
} from "./durableOperations.ts";
const request = (value = true): OperationRequest => ({
  name: "shopping_items",
  rpc: false,
  method: "POST",
  body: { id: "milk", completed: value },
  query: [],
  prefer: "resolution=merge-duplicates",
  accept: "",
});
const values = new Map<string, string>();
let offline = true,
  storageFails = false,
  removalFails = false,
  sends = 0,
  sequence = 0,
  serverValue = false,
  gates: (() => void)[] = [];
const receipts = new Map<string, unknown>(),
  sent: PendingOperation[] = [];
const storage = {
  getItem: async (key: string) => values.get(key) ?? null,
  setItem: async (key: string, raw: string) => {
    if (
      storageFails ||
      (removalFails && JSON.parse(raw).operations.length === 0)
    )
      throw Error("Device full");
    values.set(key, raw);
  },
};
function fixture(
  userId = "avery",
  behavior?: (op: PendingOperation) => Promise<any>,
) {
  return new DurableOperations({
    userId,
    storage,
    makeId: () => `operation-${++sequence}`,
    changed: () => {},
    send: async (op) => {
      sends++;
      sent.push(op);
      if (behavior) return behavior(op);
      if (offline) throw Error("Offline");
      if (!receipts.has(op.id)) {
        serverValue = (op.request.body as any).completed;
        receipts.set(op.id, serverValue);
      }
      return { status: 200, data: receipts.get(op.id) };
    },
  });
}
function reset() {
  values.clear();
  receipts.clear();
  sent.length = 0;
  offline = true;
  storageFails = false;
  removalFails = false;
  sends = 0;
  serverValue = false;
}
// Failed save -> terminate all memory -> new process model restores the exact operation ID.
reset();
let a = fixture();
await assert.rejects(a.submit(request(), "avery:home"));
const durableId = a.pending[0].id;
a.dispose();
offline = false;
const b = fixture();
await b.initialize();
assert.equal(serverValue, true);
assert.equal(sent.at(-1)?.id, durableId);
assert.equal(b.pending.length, 0);
// A server commit whose response was lost is replayed using the same receipt.
reset();
let commits = 0;
a = fixture("avery", async (op) => {
  if (!receipts.has(op.id)) {
    commits++;
    receipts.set(op.id, true);
  }
  throw Error("ACK lost");
});
await assert.rejects(a.submit(request(), "avery:home"));
a.dispose();
offline = false;
await fixture().initialize();
assert.equal(commits, 1);
assert.equal(receipts.size, 1);
// Every tap reaches disk while an earlier network call is stalled; check/undo/check remains ordered.
reset();
let release!: () => void;
const gate = new Promise<void>((resolve) => (release = resolve));
a = fixture("avery", async (op) => {
  await gate;
  throw Error("Offline");
});
const first = a.submit(request(true), "avery:home").catch(() => {});
await new Promise((resolve) => setTimeout(resolve, 0));
const second = a.submit(request(false), "avery:home").catch(() => {});
const third = a.submit(request(true), "avery:home").catch(() => {});
await new Promise((resolve) => setTimeout(resolve, 0));
assert.deepEqual(
  JSON.parse(values.get(operationStorageKey("avery"))!).operations.map(
    (op: any) => op.request.body.completed,
  ),
  [true, false, true],
);
a.dispose();
release();
await Promise.all([first, second, third]);
offline = false;
await fixture().initialize();
assert.equal(serverValue, true);
assert.equal(receipts.size, 3);
// Duplicate repeated Save coalesces only consecutive identical pending requests.
reset();
a = fixture();
await assert.rejects(a.submit(request(), "avery:home"));
await assert.rejects(a.submit(request(), "avery:home"));
assert.equal(a.pending.length, 1);
// Local storage refusal never sends an unjournaled operation.
reset();
storageFails = true;
a = fixture();
await assert.rejects(a.submit(request(), "avery:home"));
assert.equal(sends, 0);
// Local acknowledgement/removal failure retains the request for safe receipt replay.
reset();
offline = false;
removalFails = true;
a = fixture();
await assert.rejects(a.submit(request(), "avery:home"));
assert.equal(receipts.size, 1);
a.dispose();
removalFails = false;
await fixture().initialize();
assert.equal(receipts.size, 1);
assert.equal(serverValue, true);
// Permanent rejection stays reviewable without blocking unrelated commands.
reset();
a = fixture("avery", async (op) => ({
  status: (op.request.body as any).completed ? 403 : 200,
  data: null,
}));
assert.equal((await a.submit(request(true), "avery:home")).status, 403);
await a.submit(request(false), "avery:home");
assert.equal(a.pending.length, 0);
// Account separation and malformed-storage protection.
reset();
a = fixture();
await assert.rejects(a.submit(request(), "avery:home"));
a.dispose();
offline = false;
await fixture("blake").initialize();
assert.equal(sends, 1);
assert.equal(serverValue, false);
values.set(operationStorageKey("broken"), "not-json");
const broken = fixture("broken");
await assert.rejects(broken.initialize());
assert.equal(values.get(operationStorageKey("broken")), "not-json");
console.log(
  "Durable operation restart, lost ACK, ordering, storage failure, receipt reuse, rejection and account isolation tests passed",
);

// PostgREST maps integrity violations to 409; these require review rather than
// an endless retry that fences every subsequent cold household read.
for (const result of [
  { status: 409, data: { code: "23503", message: "Missing shopping list" } },
  { status: 409, data: { code: "23505", message: "Duplicate key" } },
  { status: 422, data: { code: "23503", message: "Review saved data" } },
]) {
  const retained = new Map<string, string>();
  const queue = new DurableOperations({ userId: "constraint-user", makeId: () => "constraint-id",
    storage: { getItem: async k => retained.get(k) ?? null, setItem: async(k,v) => { retained.set(k,v); } },
    changed: () => {}, send: async () => result });
  const response = await queue.submit(request(), "constraint-user:household");
  assert.equal(response.status, result.status);
  assert.equal(queue.pending.length, 1);
  assert.equal(queue.pending[0].rejected, true);
  assert.equal(queue.pending[0].id, "constraint-id");
  assert.equal(queue.pending[0].request.body && (queue.pending[0].request.body as any).id, "milk");
  assert([...retained.values()].some(raw => raw.includes("Missing shopping list") || raw.includes("Duplicate key") || raw.includes("Review saved data")));
  queue.dispose();
}
console.log("Integrity rejections retain original operation IDs/payloads without permanent pending status");

{
  const archiveDisk = new Map<string, string>();let count = 0, failDisk = false;
  const queue = new DurableOperations({ userId: "archive-user", makeId: () => `archive-${++count}`,
    storage: { getItem: async k => archiveDisk.get(k) ?? null, setItem: async(k,v) => { if(failDisk) throw Error("Storage unavailable"); archiveDisk.set(k,v); } },
    changed: () => {}, send: async () => ({ status: 422, data: { code: "23503" } }) });
  await queue.submit(request(), "archive-user:home");
  await queue.submit(request(false), "archive-user:other-home");
  await assert.rejects(queue.archiveRejected("archive-user:other-home", ["archive-1"]));
  failDisk = true;
  await assert.rejects(queue.archiveRejected("archive-user:home", ["archive-1"]));
  assert.equal(queue.pending.length, 2, "failed archive writes must leave the warning and data intact");
  failDisk = false;
  await queue.archiveRejected("archive-user:home", ["archive-1"]);
  assert.equal(queue.pending.length, 1);
  assert.equal(queue.pending[0].id, "archive-2", "another household's rejected change remains untouched");
  const archived = JSON.parse([...archiveDisk.values()][0]).operations.find((op: any) => op.id === "archive-1");
  assert.equal(archived.resolved, true);assert.equal(archived.rejected, true);
  assert.deepEqual(archived.request, request(), "archiving retains the original request");
  await assert.rejects(queue.archiveRejected("archive-user:home", ["archive-1"]), /changed/);
  queue.dispose();
  await assert.rejects(queue.archiveRejected("archive-user:other-home", ["archive-2"]), /account changed/);
}
console.log("Rejected-attempt archival preserves payloads, other households, disk-failure safety and stale-review protection");

// Repeated automatic snapshot/claim pairs must remain bounded when offline.
// Distinct user actions and A -> B -> A snapshots retain their original order.
{
  const disk = new Map<string,string>();let sequence = 0;
  const queue = new DurableOperations({userId:"storm",makeId:()=>`storm-${++sequence}`,
    storage:{getItem:async k=>disk.get(k)??null,setItem:async(k,v)=>{disk.set(k,v);}},
    changed:()=>{},send:async()=>{throw Error("offline");}});
  const snapshot = (value: number): OperationRequest => ({...request(),name:"household_states",body:{household_id:"home",state:{value}}});
  const claim: OperationRequest = {...request(),name:"recurring_chore_occurrence_keys",body:[{household_id:"home",recurrence_series_id:"daily",scheduled_date:"2026-12-03"}]};
  for(let i=0;i<300;i++){await queue.prepare(snapshot(1),"storm:home");await queue.prepare(claim,"storm:home");}
  assert.equal(queue.pending.length,2,"600 repeated renders must retain only their two original pending receipts");
  assert.equal(queue.pending[0].id,"storm-1");
  await queue.prepare(snapshot(2),"storm:home");await queue.prepare(snapshot(1),"storm:home");
  assert.equal(queue.pending.length,4,"different snapshot intentions cannot be merged");
  await queue.prepare(request(true),"storm:home");await queue.prepare(request(false),"storm:home");await queue.prepare(request(true),"storm:home");
  assert.equal(queue.pending.length,7,"complete, undo and complete remain distinct actions");
  await queue.prepare({...request(),name:"batch",rpc:true,body:[]},"storm:home");
  await queue.prepare(snapshot(1),"storm:home");
  assert.equal(queue.pending.length,9,"RPCs are ordering barriers, even for matching snapshots");
}
console.log("Repeated snapshot/claim storms stay bounded without dropping chore toggles or reordering changed state.");

{
 const disk=new Map<string,string>();let count=0;
 const queue=new DurableOperations({userId:"ordered",makeId:()=>`ordered-${++count}`,storage:{getItem:async k=>disk.get(k)??null,setItem:async(k,v)=>{disk.set(k,v);}},changed:()=>{},send:async()=>{throw Error("offline");}});
 const first={...request(),name:"household_states",body:{household_id:"home",state:{homeProfile:{a:1,b:2},roommates:[]}}};
 const second={...first,body:{state:{roommates:[],homeProfile:{b:2,a:1}},household_id:"home"}};
 await queue.prepare(first,"ordered:home");await queue.prepare(second,"ordered:home");
 assert.equal(queue.pending.length,1,"equivalent JSON object order reuses the exact original operation ID and payload");
 assert.deepEqual(queue.pending[0].request,first);queue.dispose();
}
