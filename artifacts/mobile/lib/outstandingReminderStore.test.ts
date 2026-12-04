import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const pending: Array<{
  name: string;
  args: any;
  resolve: (value: any) => void;
}> = [];
const exports: any = {};
runInNewContext(
  ts.transpileModule(readFileSync("lib/outstandingReminderStore.ts", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  {
    exports,
    Set,
    Error,
    Intl,
    require: (name: string) =>
      name === "react"
        ? { useSyncExternalStore: () => {} }
        : {
            supabase: {
              rpc: (name: string, args: any) =>
                new Promise((resolve) => pending.push({ name, args, resolve })),
            },
          },
  },
);
const store = exports.outstandingReminders;
const settings = {
  expenses: false,
  borrowing: false,
  timezone: "UTC",
  eligible_after: "2026-12-11",
};
const payload = (title: string) => ({
  error: null,
  data: {
    settings,
    items: [{ kind: "expense", id: title, title, role: "recipient" }],
  },
});
const a = store.setUser("a");
const b = store.setUser("b");
pending[1].resolve(payload("B private"));
await b;
pending[0].resolve(payload("A private"));
await a;
assert.equal(store.getSnapshot().userId, "b");
assert.equal(
  store.getSnapshot().items[0].title,
  "B private",
  "late response cannot expose previous account items",
);
const snooze = store.snooze(store.getSnapshot().items[0]);
assert.equal(store.getSnapshot().busy, true);
assert.equal(
  store.getSnapshot().items[0].snoozed_until,
  undefined,
  "do not claim snooze before acknowledgement",
);
let rejected = false;
try {
  await store.snooze(store.getSnapshot().items[0]);
} catch {
  rejected = true;
}
assert(rejected, "concurrent snooze is blocked");
pending[2].resolve({ error: { message: "offline" } });
await assert.rejects(snooze);
assert.equal(store.getSnapshot().items[0].title, "B private");
assert(store.getSnapshot().error);
const saved = store.save({ expenses: true });
assert.equal(
  pending[3].args.p_borrowing,
  false,
  "expense opt-in never enables borrowing",
);
const logout = store.setUser(null);
await logout;
pending[3].resolve(payload("B private"));
await saved;
assert.equal(store.getSnapshot().userId, null);
assert.equal(store.getSnapshot().items.length, 0);
assert.equal(
  store.getSnapshot().settings.expenses,
  false,
  "late save cannot restore logged-out account preferences",
);
console.log(
  "Reminder store: account switching, logout, acknowledged snoozes, failed saves, concurrent commands and independent opt-ins passed.",
);
