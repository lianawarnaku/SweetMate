import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import {
  outstandingDescription,
  reminderSnoozed,
  type OutstandingItem,
} from "./outstandingReminders.ts";
const item: OutstandingItem = {
  kind: "expense",
  id: "one",
  household_id: "home",
  title: "Groceries",
  role: "recipient",
  other_user: "payer",
  age_days: 12,
  overdue_days: null,
  amount_cents: 1800,
  snoozed_until: null,
};
assert.equal(
  outstandingDescription(item, [{ id: "payer", name: "Sumi" }]),
  "You owe Sumi $18.00",
);
assert.equal(
  outstandingDescription({ ...item, role: "owner" }, []),
  "Still owed $18.00",
);
assert.equal(
  outstandingDescription({ ...item, kind: "borrow", overdue_days: 3 }, []),
  "Return date was 3 days ago",
);
assert.equal(
  reminderSnoozed(
    { ...item, snoozed_until: "2026-12-11T10:00:00Z" },
    Date.parse("2026-12-11T10:00:00Z"),
  ),
  false,
  "snooze expires at exact boundary",
);
assert.equal(
  reminderSnoozed(
    { ...item, snoozed_until: "2026-12-11T10:00:00Z" },
    Date.parse("2026-12-10T10:00:00Z"),
  ),
  true,
);
const exports: any = {};
runInNewContext(
  ts.transpileModule(
    readFileSync(
      "../../supabase/functions/_shared/outstanding-reminders.ts",
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText,
  { exports, Date, AbortSignal, Error },
);
for (const eligible of [false, true])
  for (const transportFails of [false, true]) {
    const messages: any[] = [],
      updates: any[] = [];
    let claims = 0;
    const admin = {
      rpc: async (name: string) => ({
        error: null,
        data:
          name === "claim_outstanding_reminders"
            ? ++claims === 1
              ? [
                  {
                    id: "job",
                    device_id: "device",
                    user_id: "user",
                    expo_token: "OLD-TOKEN",
                  },
                ]
              : []
            : eligible
              ? { count: 2, expoToken: "CURRENT-TOKEN" }
              : null,
      }),
      from: () => ({
        update: (value: any) => {
          updates.push(value);
          const q: any = {
            eq: () => q,
            then: (resolve: any) => resolve({ error: null }),
          };
          return q;
        },
      }),
    };
    const request = async (_url: string, args: any) => {
      messages.push(JSON.parse(args.body));
      if (transportFails) throw new Error("lost acknowledgement");
      return {
        ok: true,
        json: async () => ({ data: [{ status: "ok", id: "ticket" }] }),
      };
    };
    await exports.processOutstandingReminders(admin, undefined, request);
    await exports.processOutstandingReminders(admin, undefined, request);
    assert.equal(
      messages.length,
      eligible ? 1 : 0,
      "live eligibility gates every send; claim is consumed once",
    );
    if (eligible) {
      assert.equal(messages[0][0].to, "CURRENT-TOKEN");
      assert.equal(messages[0][0].title, "A little nudge");
      assert.deepEqual(messages[0][0].data, {
        type: "outstanding-reminder",
        deliveryId: "job",
      });
      assert(!JSON.stringify(messages).includes("Sumi"));
    }
    assert.equal(
      updates[0].state,
      eligible && !transportFails ? "sent" : "failed",
    );
  }
console.log(
  "Weekly reminders: eligibility recheck, generic private payloads, fresh device token, transport failure and duplicate suppression passed.",
);
