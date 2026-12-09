import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as durable from "./durableOperations.ts";
import { SaveFeedbackStore, saveRequest } from "./saveFeedback.ts";
const source = ts.transpileModule(
  readFileSync("lib/durableMutationFetch.ts", "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const feedback = new SaveFeedbackStore(),
  exports: any = {};
runInNewContext(source, {
  exports,
  Response,
  Headers,
  URL,
  JSON,
  Map,
  Set,
  Promise,
  Error,
  atob,
  require: (name: string) => {
    if (name === "./durableOperations") return durable;
    if (name === "./saveFeedback")
      return { saveFeedback: feedback, saveRequest };
    throw Error(name);
  },
});
let seq = 0,
  offline = false,
  lostAck = false,
  missing = false,
  conflicting = false,
  paused = false,
  integrityRejected = false;
const disk = new Map<string, string>(),
  receipts = new Map<string, any>(),
  requests: any[] = [],
  direct: string[] = [];
const storage = {
  getItem: async (key: string) => disk.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    disk.set(key, value);
  },
};
const network: any = async (input: string, init: any) => {
  const url = String(input);
  if (!url.endsWith("/rpc/execute_app_operation")) {
    direct.push(url);
    return new Response(JSON.stringify([{ id: "milk" }]), { status: 200 });
  }
  const payload = JSON.parse(init.body);
  requests.push({ ...payload, authorization: init.headers.Authorization });
  if (offline) throw Error("Offline");
  if (integrityRejected) return new Response(JSON.stringify({ status: 422, data: { code: "23503", message: "Missing parent list" } }), { status: 200 });
  if (paused) return new Response(JSON.stringify({ code: "08006", details: "SM_WRITE_PAUSED", message: "Saves are temporarily paused" }), { status: 503 });
  if (conflicting) return new Response(JSON.stringify({ code: "PT409", details: "SM_CHORE_CONFLICT", message: "Refresh this chore" }), { status: 409 });
  if (missing)
    return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
  if (!receipts.has(payload.operation_id))
    receipts.set(payload.operation_id, {
      status: 200,
      data: { id: "milk", completed: true },
    });
  if (lostAck) {
    lostAck = false;
    throw Error("Success response lost");
  }
  return new Response(JSON.stringify(receipts.get(payload.operation_id)), {
    status: 200,
  });
};
const make = () =>
  exports.createDurableMutationFetch({
    baseUrl: "https://local.invalid",
    anonKey: "public",
    fetcher: network,
    storage,
    makeId: () => `id-${++seq}`,
  });
const session = { userId: "avery", accessToken: "a-token" };
const post = (body: any) => ({
  method: "POST",
  headers: {
    Authorization: "Bearer a-token",
    Prefer: "resolution=merge-duplicates",
  },
  body: JSON.stringify(body),
});
const table = "https://local.invalid/rest/v1/shopping_items?on_conflict=id";
let app = make();
app.setSession(session);
feedback.setScope("avery:home");
offline = true;
assert.equal(
  (
    await app.fetch(
      table,
      post({ id: "milk", household_id: "home", completed: true }),
    )
  ).status,
  503,
);
assert.equal(app.pending.length, 1);
assert.equal(feedback.getSnapshot().issues[0].phase, "failed");
assert(![...disk.values()].join().includes("a-token"));
const original = app.pending[0].id;
app.setSession(null);
app = make();
app.setSession(session);
assert.equal(
  (await app.fetch("https://local.invalid/rest/v1/shopping_items")).status,
  503,
  "cold snapshots cannot erase a pending edit",
);
// Account routing must stay available while household content is fenced. Otherwise
// a cold pending save blocks membership discovery and hides its own recovery UI.
const routingDisk = new Map(disk);
for (const name of ["household_members", "households"]) {
  assert.equal((await app.fetch(`https://local.invalid/rest/v1/${name}?select=id`)).status, 200,
    "pending household edits must not block account membership discovery");
}
assert.equal((await app.fetch("https://local.invalid/rest/v1/rpc/get_notification_preferences", post({}))).status, 200,
  "notification preferences do not wait behind unrelated household pending saves");
assert.deepEqual(disk, routingDisk, "routing reads preserve every saved operation");
assert.equal(app.pending[0].id, original);
assert.equal((await app.fetch("https://local.invalid/rest/v1/household_states")).status, 503,
  "shared snapshots remain fenced until pending writes recover");

// A failed local journal read must not prevent authoritative access discovery.
let storageReads = 0, storageWrites = 0;
const brokenStorage = exports.createDurableMutationFetch({
  baseUrl: "https://local.invalid", anonKey: "public-test", fetcher: network,
  storage: {
    getItem: async () => { storageReads++; throw Error("Unreadable journal fixture"); },
    setItem: async () => { storageWrites++; },
  }, makeId: () => "unused",
});
brokenStorage.setSession({ userId: "unreadable", accessToken: "fixture-token" });
assert.equal((await brokenStorage.fetch("https://local.invalid/rest/v1/household_members")).status, 200);
assert.equal(storageReads, 0, "account reads do not wait for journal initialization or replay");
assert.equal((await brokenStorage.fetch("https://local.invalid/rest/v1/household_states")).status, 503);
assert.equal(storageWrites, 0, "an unreadable journal is never replaced or cleared");
const deniedAccess = exports.createDurableMutationFetch({
  baseUrl: "https://local.invalid", anonKey: "public-test",
  fetcher: async () => new Response(JSON.stringify({ code: "42501" }), { status: 403 }),
  storage, makeId: () => "unused",
});
deniedAccess.setSession(session);
assert.equal((await deniedAccess.fetch("https://local.invalid/rest/v1/household_members")).status, 403,
  "routing reads preserve real server permission failures");

let recovered = 0;
app.subscribeRecovery(() => recovered++);
offline = false;
await app.retry();
assert.equal(recovered, 1);
assert.equal(requests.at(-1).operation_id, original);
assert.equal(app.pending.length, 0);
assert.equal(feedback.getSnapshot().issues.length, 0);
assert.equal(
  (await app.fetch("https://local.invalid/rest/v1/shopping_items")).status,
  200,
);
// Lost acknowledgement -> new transport/process -> same server receipt.
lostAck = true;
assert.equal(
  (
    await app.fetch(
      table,
      post({ id: "milk", household_id: "home", completed: false }),
    )
  ).status,
  503,
);
const lost = app.pending[0].id,
  receiptCount = receipts.size;
app.setSession(null);
app = make();
app.setSession(session);
await app.initialize();
assert.equal(requests.at(-1).operation_id, lost);
assert.equal(receipts.size, receiptCount);
// Sign-out/user change cannot execute the prior user's journal.
offline = true;
await app.fetch(
  table,
  post({ id: "milk", household_id: "home", completed: true }),
);
app.setSession({ userId: "blake", accessToken: "b-token" });
const before = requests.length;
await app.initialize();
assert.equal(requests.length, before);
assert.equal(
  (
    await app.fetch(
      table,
      post({ id: "milk", household_id: "home", completed: true }),
    )
  ).status,
  401,
);
// Auth/Edge calls, read RPCs and the existing expense queue retain their specialized handling.
await app.fetch("https://local.invalid/auth/v1/user", {
  method: "PUT",
  body: JSON.stringify({ password: "test-only" }),
});
await app.fetch("https://local.invalid/functions/v1/delete-account", {
  method: "POST",
  body: "{}",
});
await app.fetch("https://local.invalid/rest/v1/rpc/mutate_expense", {
  method: "POST",
  body: "{}",
});
assert(![...disk.values()].join().includes("password"));
assert.equal(
  (
    await app.fetch("https://local.invalid/rest/v1/unknown", {
      method: "POST",
      body: "{}",
    })
  ).status,
  400,
);
// An undeployed receipt endpoint fails closed and keeps the save pending.
app.setSession(session);
offline = false;
missing = true;
await app.fetch(
  table,
  post({ id: "milk", household_id: "home", completed: true }),
);
assert(app.pending.some((op: any) => !op.rejected));
console.log(
  "Durable Supabase transport cold recovery, feedback, credential exclusion, account change, specialized bypass and deployment guard tests passed",
);

// The real transport must expose a reviewable conflict and trigger refresh,
// rather than retrying a stale action forever or blocking canonical reads.
app.setSession(null); disk.clear(); missing = false; conflicting = true;
app = make(); app.setSession(session); feedback.setScope("avery:home");
let conflictRefreshes = 0; app.subscribeRecovery(() => conflictRefreshes++);
const conflictResponse = await app.fetch("https://local.invalid/rest/v1/chores?on_conflict=id", post({ id: "conflict", household_id: "home", completed: true, completion_revision: 1 }));
assert.equal(conflictResponse.status, 409);
for (let i = 0; i < 8; i++) await Promise.resolve();
assert(conflictRefreshes > 0, "rejected completion must request canonical reload");
assert(app.pending[0].conflict);
assert(feedback.getSnapshot().issues.some((issue: any) => issue.failureMessage?.includes("changed on another device")));
const conflictCalls = requests.length;
await app.retry(true);
assert.equal(requests.length, conflictCalls, "Retry must not resend the stale version");
assert.equal((await app.fetch("https://local.invalid/rest/v1/chores")).status, 200, "canonical reads must reopen for conflict resolution");
app.setSession(null);
console.log("Actual durable transport exposes completion conflicts, requests canonical reload and prevents stale Retry replay.");

conflicting = false; paused = true; disk.clear();
app = make(); app.setSession(session); feedback.setScope("avery:home");
assert.equal((await app.fetch(table, post({ id: "paused-item", household_id: "home", completed: true }))).status, 503);
const pausedId = app.pending[0].id;
const pausedBytes = disk.get(durable.operationStorageKey("avery"));
await app.retry(true);
assert.equal(app.pending[0].rejected, undefined);
assert.equal(disk.get(durable.operationStorageKey("avery")), pausedBytes, "temporary pause cannot discard or rewrite a saved action");
paused = false; await app.retry();
assert.equal(app.pending.length, 0);
assert(requests.filter(request => request.operation_id === pausedId).length >= 2);
assert(receipts.has(pausedId), "resume must use the original operation receipt");
app.setSession(null);
console.log("Write-pause HTTP 503 retains the exact pending journal and resumes with the original operation ID.");

{
  const review = make(), scope = "review-user:home";
  review.setSession({ userId: "review-user", accessToken: "a-token" });
  feedback.setScope(scope);integrityRejected = true;
  const failed = await review.fetch(table, post({ id: "review-item", household_id: "home", list_id: "missing", name: "Milk" }));
  assert.equal(failed.status, 422);
  const issue = feedback.getSnapshot().issues[0];
  assert(issue.resolution);
  assert.deepEqual(Array.from(issue.itemNames ?? []), ["Milk"], "save notices receive the actual unsaved item names");
  assert.match(issue.resolution.message, /Milk/);
  const count = requests.length;
  // Reconnecting while a user reads the confirmation must not invalidate the same review.
  await review.retry(false);
  assert.equal(feedback.getSnapshot().issues[0].resolution?.token, issue.resolution.token, "unchanged rejected attempts keep the open review valid across refreshes");
  await feedback.resolve(scope, issue.key, issue.resolution.token);
  assert.equal(requests.length, count, "resolving a rejected attempt must send no server mutation");
  assert.equal(review.pending.length, 0);
  assert.equal(feedback.getSnapshot().issues.length, 0);
  assert([...disk.values()].some(raw => raw.includes('"id":"review-item"') && raw.includes('"resolved":true')), "archived local details remain durable");
  integrityRejected = false;
}

{
  const review = make(), scope = "changed-review-user:home";
  review.setSession({ userId: "changed-review-user", accessToken: "a-token" });
  feedback.setScope(scope); integrityRejected = true;
  await review.fetch(table, post({ id: "first-rejected", household_id: "home", list_id: "missing", name: "Milk" }));
  const original = feedback.getSnapshot().issues[0]; assert(original.resolution);
  await review.fetch(table, post({ id: "second-rejected", household_id: "home", list_id: "missing", name: "Rice" }));
  await assert.rejects(feedback.resolve(scope, original.key, original.resolution.token), /no longer current/);
  assert.equal(review.pending.length, 2, "stale confirmations must not archive newly added attempts");
  const current = feedback.getSnapshot().issues[0]; assert(current.resolution);
  const count = requests.length;
  await feedback.resolve(scope, current.key, current.resolution.token);
  assert.equal(review.pending.length, 0);
  assert.equal(requests.length, count, "confirmed local archival makes no household mutation");
  assert.equal(feedback.getSnapshot().issues.length, 0);
  integrityRejected = false;
}
console.log("Saved-change review survives unchanged background refresh and rejects changed-attempt confirmations.");

// Peer acknowledgements of live writes must not continually reconnect the
// whole household. Only cold-start fenced writes require that recovery reload.
for (const cold of [false, true]) {
  const disk = new Map<string,string>();let changed: (()=>void)|undefined, reloads=0;
  const scope="peer-user:home", key=durable.operationStorageKey("peer-user");
  const op={id:"peer-receipt",scope,fingerprint:"original",request:{name:"household_states",method:"POST",rpc:false,body:{household_id:"home",state:{}},query:[],prefer:"",accept:""}};
  if(cold)disk.set(key,JSON.stringify({version:1,operations:[op]}));
  const peer=exports.createDurableMutationFetch({baseUrl:"https://peer.invalid",anonKey:"public",makeId:()=>"live-receipt",
    fetcher:async()=>{throw Error("offline");},storage:{getItem:async(k:string)=>disk.get(k)??null,setItem:async(k:string,v:string)=>{disk.set(k,v);}},
    coordination:{exclusive:async(_name:string,work:()=>Promise<unknown>)=>work(),subscribe:(_key:string,fn:()=>void)=>{changed=fn;return()=>{};}}});
  peer.setSession({userId:"peer-user",accessToken:"peer-token"});feedback.setScope(scope);
  peer.subscribeRecovery(()=>reloads++);await peer.initialize();
  if(!cold)await peer.fetch("https://peer.invalid/rest/v1/household_states",{method:"POST",headers:{Authorization:"Bearer peer-token"},body:JSON.stringify({household_id:"home",state:{}})});
  disk.set(key,JSON.stringify({version:1,operations:[]}));changed!();
  for(let i=0;i<30;i++)await Promise.resolve();
  assert.equal(reloads,cold?1:0,cold?"cold fenced snapshots must recover after a peer drains":"ordinary peer confirmations must not trigger snapshot feedback loops");
  peer.setSession(null);
}
console.log("Peer confirmations refresh cold startup fences without rehydrating households after every live save.");

// Queue admission and a request waiting for acknowledgement are not failures.
{
 const disk=new Map<string,string>();let release!:(value:Response)=>void;
 const scope='queued-user:home';const phases:string[]=[];
 const transport=exports.createDurableMutationFetch({baseUrl:'https://queued.invalid',anonKey:'public',makeId:()=> 'queue-receipt',storage:{getItem:async(k:string)=>disk.get(k)??null,setItem:async(k:string,v:string)=>{disk.set(k,v);}},fetcher:()=>new Promise<Response>(resolve=>{release=resolve;})});
 transport.setSession({userId:'queued-user',accessToken:'test-token'});feedback.setScope(scope);await transport.initialize();
 const stop=feedback.subscribe(()=>phases.push(...feedback.getSnapshot().issues.map(issue=>issue.phase)));
 const write=transport.fetch('https://queued.invalid/rest/v1/household_states',{method:'POST',headers:{Authorization:'Bearer test-token'},body:JSON.stringify({household_id:'home',state:{roommates:[]}})});
 for(let i=0;i<80;i++)await Promise.resolve();
 assert(phases.includes('pending'));assert(!phases.includes('failed'),'a new queued write must never flash a failed-save warning');
 release(new Response(JSON.stringify({status:201,data:null}),{status:200}));await write;
 assert.equal(feedback.getSnapshot().issues.length,0);assert(!phases.includes('failed'),'an acknowledged write never reports failure');stop();transport.setSession(null);
}
console.log('Fresh queued saves and pending acknowledgements never flash failed-save warnings.');

// Net settlements own the expense outbox and bypass the household journal.
{
  let sent = 0;
  const transport = exports.createDurableMutationFetch({baseUrl:'https://net.invalid',anonKey:'public',makeId:()=> 'unused',fetcher:async()=>{sent++;return new Response('{}',{status:200});},storage:{getItem:async()=>null,setItem:async()=>{throw new Error('must not queue in household journal');}}});
  transport.setSession({userId:'net-user',accessToken:'test-token'});
  const response = await transport.fetch('https://net.invalid/rest/v1/rpc/mutate_expense_net', {method:'POST',body:JSON.stringify({p_action:'net_settle'})});
  assert.equal(response.status,200);assert.equal(sent,1);transport.setSession(null);
}
