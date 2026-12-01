import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { defaultNotificationPreferences } from "./notificationPolicy.ts";
const reads: ((value: any) => void)[] = [],
  writes: any[] = [],
  exports: any = {};
runInNewContext(
  ts.transpileModule(readFileSync("lib/notificationPreferences.ts", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  {
    exports,
    Intl,
    Set,
    require: (name: string) => {
      if (name === "react") return { useSyncExternalStore: () => {} };
      if (name === "./notificationPolicy")
        return { defaultNotificationPreferences };
      if (name === "./supabase")
        return {
          supabase: {
            rpc: (method: string, args: any) =>
              method === "get_notification_preferences"
                ? new Promise((resolve) => reads.push(resolve))
                : (writes.push(args),
                  Promise.resolve({
                    data: args.p_preferences ?? {
                      ...defaultNotificationPreferences(),
                      timezone: args.p_timezone,
                    },
                    error: null,
                  })),
          },
        };
      throw Error(name);
    },
  },
);
const prefs = exports.notificationPreferences;
const a = prefs.setUser("a"),
  b = prefs.setUser("b");
reads[1]({
  data: { ...defaultNotificationPreferences(), expenses: false },
  error: null,
});
await b;
reads[0]({
  data: { ...defaultNotificationPreferences(), expenses: true },
  error: null,
});
await a;
assert.equal(prefs.getSnapshot().userId, "b");
assert.equal(
  prefs.getSnapshot().preferences.expenses,
  false,
  "a stale account response cannot leak into the next account",
);
const refresh = prefs.refresh();
await prefs.save({ chores: false });
reads[2]({ data: defaultNotificationPreferences(), error: null });
await refresh;
assert.equal(
  prefs.getSnapshot().preferences.chores,
  false,
  "an older refresh cannot overwrite a confirmed settings edit",
);
const fresh = prefs.setUser("new");
reads[3]({ data: null, error: null });
await fresh;
assert(writes.at(-1).p_timezone);
assert.equal(
  prefs.getSnapshot().ready,
  true,
  "initial notification defaults persist on the server before registration",
);
await prefs.setUser(null);
assert.equal(prefs.getSnapshot().ready, false);
console.log(
  "Notification preferences isolate account switches, reject stale refreshes and persist matching notification defaults.",
);
