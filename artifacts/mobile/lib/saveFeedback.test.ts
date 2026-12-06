import assert from "node:assert/strict";
import { SaveFeedbackStore, saveRequest } from "./saveFeedback.ts";
const store = new SaveFeedbackStore(),
  scope = "user:home";
store.setScope(scope);
let finish!: () => void, reject!: (error: Error) => void;
let attempts = 0;
const run = () =>
  store.run(scope, "shopping", "Shopping", run, () => {
    attempts++;
    return new Promise<void>((yes, no) => {
      finish = yes;
      reject = no;
    });
  });
const first = run().catch((error) => error);
assert.equal(store.getSnapshot().issues[0].phase, "pending");
reject(new Error("Do not display this private provider response"));
await first;
assert.equal(store.getSnapshot().issues[0].phase, "failed");
assert(!JSON.stringify(store.getSnapshot()).includes("provider response"));
const retry = store.retry(scope);
const duplicate = store.retry(scope);
assert.equal(
  attempts,
  2,
  "repeated Retry taps share the newly pending attempt",
);
assert.equal(store.getSnapshot().issues[0].phase, "pending");
finish();
await Promise.all([retry, duplicate]);
assert.equal(store.getSnapshot().issues.length, 0);
{
  const old = store.begin(scope, "chore", "Chores", async () => {});
  const newer = store.begin(scope, "chore", "Chores", async () => {});
  store.finish(old, true);
  assert.equal(store.getSnapshot().issues[0].phase, "pending");
  store.finish(newer, true);
  store.finish(old);
  assert.equal(
    store.getSnapshot().issues[0].phase,
    "failed",
    "an old success cannot hide a newer failure",
  );
  store.setScope("different:household");
  await store.retry(scope);
  assert.equal(attempts, 2);
  store.setScope(scope);
  store.finish(newer, true);
  assert.equal(
    store.getSnapshot().issues.length,
    0,
    "returning to a scope cannot revive an earlier session's callbacks",
  );
}
{
  let signal: AbortSignal | undefined;
  await assert.rejects(
    saveRequest((value) => {
      signal = value;
      return new Promise<void>(() => {});
    }, 5),
    /timed out/,
  );
  assert.equal(
    signal?.aborted,
    true,
    "an unresponsive request must leave Saving and become retryable",
  );
  assert.equal(
    await saveRequest(async () => "acknowledged", 50),
    "acknowledged",
  );
}
console.log(
  "Save feedback: immediate pending, explicit failed state, retry coalescing, stale acknowledgements, safe copy, scope isolation and timeout passed.",
);

{
  const ticket = store.begin(
    scope,
    "google",
    "Google schedule",
    async () => {},
  );
  store.finish(ticket, true);
  store.showInline(scope, "google", true);
  assert.deepEqual(
    store.getSnapshot().inlineKeys,
    ["google"],
    "an open detail form owns its save notice",
  );
  store.showInline(scope, "google", false);
  assert.deepEqual(store.getSnapshot().inlineKeys, []);
  store.discard(scope, "google");
  assert.equal(store.getSnapshot().issues.length, 0);
}
{
  store.setScope(scope);let resolutions = 0;
  const old = store.begin(scope, "review", "Shopping", async () => {}, "Rejected", { message: "Archive failed edit", run: async () => { resolutions++; } });
  store.finish(old, true);
  const token = store.getSnapshot().issues[0].resolution!.token;
  const current = store.begin(scope, "review", "Shopping", async () => {}, "New rejection", { message: "New edit", run: async () => { resolutions++; } });
  store.finish(current, true);
  await assert.rejects(store.resolve(scope, "review", token), /no longer current/);
  assert.equal(resolutions, 0);
  const currentToken = store.getSnapshot().issues[0].resolution!.token;
  store.setScope("different:home");
  await assert.rejects(store.resolve(scope, "review", currentToken));
  assert.equal(resolutions, 0, "stale confirmations cannot resolve another scope");
}

{
  store.setScope(scope);let retries = 0;
  const ticket = store.begin(scope, "reviewable", "Shopping", async () => { retries++; }, "Review required", { message: "Review", run: async () => {} });
  store.finish(ticket, true);
  await store.retry(scope);
  assert.equal(retries, 0, "foreground auto-retry must not resend an already rejected reviewable edit");
}

// Dismissing presentation never discards an operation or acknowledges success.
{
  const feedback = new SaveFeedbackStore();
  feedback.setScope("member:home");
  let succeed = false, attempts = 0;
  const work = async () => { attempts++; if (!succeed) throw new Error("offline"); };
  feedback.reportStatus("member:home", "status:google", "Google Calendar", "Connection unavailable", work);
  feedback.dismiss("member:home", ["status:google"]);
  assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, true);
  feedback.reportStatus("member:home", "status:google", "Google Calendar", "Connection unavailable", work);
  feedback.reportStatus("member:home", "status:google", "Google Calendar", "Still unavailable; retry later", work);
  assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, true, "updated copy for an unresolved incident stays dismissed");
  await feedback.retry("member:home");
  assert.equal(attempts, 0, "foreground retry never launches status actions such as Google consent");
  await feedback.retry("member:home", "status:google");
  assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, true, "failed retry cannot reshow a dismissed banner");
  assert.equal(feedback.getSnapshot().issues[0].attentionRequired, true, "retry preserves the unresolved inbox entry");
  succeed = true;
  await feedback.retry("member:home", "status:google");
  assert.equal(feedback.getSnapshot().issues.length, 1, "a returned request alone cannot resolve a live issue");
  feedback.reportStatus("member:home", "status:google", "Google Calendar", null, work);
  assert.equal(feedback.getSnapshot().issues.length, 0, "confirmed healthy source resolves the retained alert");
  feedback.reportStatus("member:home", "status:google", "Google Calendar", "Connection unavailable", work);
  assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, false, "a later new incident may show a banner");
  feedback.dismiss("member:home", ["status:google"]);
  feedback.setScope("other:home");
  assert.equal(feedback.getSnapshot().issues.length, 0, "issues do not cross account scopes");
}
{
  const feedback = new SaveFeedbackStore();
  let load!: (keys: string[]) => void;
  const writes: [string, string[]][] = [];
  feedback.connectDismissalStorage({ load: () => new Promise(resolve => { load = resolve; }), save: async (scope, keys) => { writes.push([scope, keys]); } });
  feedback.setScope("member:home");
  feedback.reportStatus("member:home", "status:google", "Google Calendar", "Connection unavailable", async () => {});
  load(["status:google"]);
  for (let i=0; i<10; i++) await Promise.resolve();
  assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, true, "dismissal is restored after app restart");
  feedback.reportStatus("member:home", "status:google", "Google Calendar", null, async () => {});
  for (let i=0; i<10; i++) await Promise.resolve();
  assert.deepEqual(writes.at(-1), ["member:home", []], "resolution removes the persisted dismissal");
}
