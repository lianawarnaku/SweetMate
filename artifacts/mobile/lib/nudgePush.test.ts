import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const exports: any = {};
runInNewContext(
  ts.transpileModule(
    readFileSync("../../supabase/functions/_shared/nudge-push.ts", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText,
  { exports, Date, AbortSignal, Error },
);
for (const permit of [false, true]) {
  const updates: any[] = [],
    messages: any[] = [];
  const job = {
    id: "delivery",
    nudge_id: "nudge",
    claim_id: "claim",
    device_id: "device",
    recipient_id: "recipient",
    expo_token: "fixture-token",
    state: "pending",
    attempts: 1,
  };
  const admin = {
    rpc: async (name: string) => ({
      data: name === "claim_nudge_push_deliveries" ? [job] : permit,
      error: null,
    }),
    from: () => ({
      update: (value: any) => {
        updates.push(value);
        const filter: any = {
          eq: () => filter,
          then: (resolve: any) => resolve({ error: null }),
        };
        return filter;
      },
    }),
  };
  await exports.processNudgePush(
    admin,
    undefined,
    async (_url: string, init: any) => {
      messages.push(JSON.parse(init.body));
      return new Response(
        JSON.stringify({ data: [{ status: "ok", id: "ticket" }] }),
        { status: 200 },
      );
    },
  );
  assert.equal(
    messages.length,
    permit ? 1 : 0,
    "changed consent, quiet hours, settled expense or signout suppress sending at final authorization",
  );
  if (permit) {
    assert.equal(messages[0][0].data.nudgeId, "nudge");
    assert(!JSON.stringify(messages).includes("amount"));
    assert.equal(updates.at(-1).state, "receipt");
  } else
    assert.equal(
      updates[0].claim_id,
      null,
      "a suppressed claim is released without sending",
    );
}
console.log(
  "Nudge worker reauthorizes immediately before send, releases deferred claims and sends privacy-safe tappable payloads.",
);
