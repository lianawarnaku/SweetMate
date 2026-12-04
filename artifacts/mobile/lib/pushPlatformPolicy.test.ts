import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const code = ts.transpileModule(
  readFileSync("components/PushNotificationManager.native.tsx", "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: false,
    },
  },
).outputText;
async function settle() {
  for (let i = 0; i < 50; i++) await Promise.resolve();
}
async function fixture(
  os: "android" | "ios",
  options: {
    userId?: string | null;
    device?: boolean;
    granted?: boolean;
    undetermined?: boolean;
    master?: boolean;
    outstanding?: boolean;
    outstandingTap?: boolean;
    quiet?: boolean;
    tap?: boolean;
    owned?: boolean;
  } = {},
) {
  const calls = {
    routes: [] as any[],
    filters: [] as any[],
    switches: [] as string[],
    errors: [] as string[],
    handler: null as any,
    permission: 0,
    request: 0,
    token: 0,
    registration: [] as unknown[][],
    unregister: 0,
    records: [] as unknown[][],
    listeners: 0,
    removals: 0,
  };
  const effects: (() => void | (() => void))[] = [];
  let foreground!: (state: string) => void;
  const listener = () => {
    calls.listeners++;
    return { remove: () => calls.removals++ };
  };
  const snapshot = {
    userId: "dummy-user" as string | null,
    ready: true,
    preferences: {
      housemate_nudges: options.master ?? true,
      chores: true,
      expenses: true,
    },
    permission: "enabled",
  };
  const permission = {
    granted: options.granted ?? true,
    status: options.undetermined
      ? "undetermined"
      : options.granted === false
        ? "denied"
        : "granted",
    ios: { status: options.quiet ? 3 : 2 },
  };
  const exports: any = {};
  runInNewContext(code, {
    exports,
    setTimeout: () => 1,
    clearTimeout: () => {},
    require: (name: string) => {
      if (name === "./OutstandingReminderManager") return {OutstandingReminderManager:()=>null};
      if (name === "@/lib/outstandingReminderStore") return {outstandingReminders:{getSnapshot:()=>({userId:"dummy-user",ready:true,items:[],settings:{expenses:options.outstanding??false,borrowing:false}}),subscribe:()=>()=>{},refresh:async()=>{}}};
      if (name === "react") return { useEffect: (fn: any) => effects.push(fn) };
      if (name === "react/jsx-runtime") return { jsx: () => null, jsxs: () => null, Fragment: "Fragment" };
      if (name === "./WeeklyChoreReminders") return { WeeklyChoreReminders: () => null };
      if (name === "./NotificationControls")
        return { NotificationPrompt: () => null };
      if (name === "react-native")
        return {
          Platform: { OS: os },
          AppState: {
            addEventListener: (_: string, fn: any) => {
              foreground = fn;
              return listener();
            },
          },
        };
      if (name === "expo-device") return { isDevice: options.device ?? true };
      if (name === "expo-constants")
        return { default: { easConfig: { projectId: "dummy-project" } } };
      if (name === "expo-router")
        return { router: { push: (route: any) => calls.routes.push(route) } };
      if (name === "@/context/AppContext")
        return {
          useAppContextSelector: (select: any) =>
            select({
              switchSweet: (id: string) => calls.switches.push(id),
              householdComplete: true,
            }),
        };
      if (name === "@/lib/supabase")
        return {
          supabase: {
            rpc: async () => ({ error: null }),
            from: () => {
              const query: any = {
                select: () => query,
                eq: (key: string, value: string) => {
                  calls.filters.push([key, value]);
                  return query;
                },
                maybeSingle: async () => ({
                  error: null,
                  data:
                    options.owned === false
                      ? null
                      : {
                          id: "nudge",
                          to_member_id: "dummy-user",
                          household_id: "home",
                          expense_id: "expense",
                        },
                }),
              };
              return query;
            },
          },
        };
      if (name === "@/lib/runtimeDiagnostics")
        return {
          reportRuntimeError: (_: string, error: unknown) => {
            calls.errors.push(String(error));
          },
        };
      if (name === "@/lib/notificationPreferences")
        return {
          notificationPreferences: {
            setUser: async (id: string) => {
              snapshot.userId = id;
            },
            getSnapshot: () => snapshot,
            suppressNudgePopup: () => {},
            setDeviceError: () => {},
            refresh: async () => {},
            subscribe: () => () => {},
            setPermission: (p: string) => {
              snapshot.permission = p;
            },
          },
        };
      if (name === "@/lib/notificationDevice")
        return {
          checkNotificationPermission: async () => {
            calls.permission++;
            snapshot.permission = options.quiet
              ? "quiet"
              : options.undetermined
                ? "not_requested"
                : permission.granted
                  ? "enabled"
                  : "disabled";
            return permission;
          },
          onNotificationPermissionChange: () => () => {},
        };
      if (name === "@/lib/pushRegistration")
        return {
          registerPushDevice: async (...args: any[]) => {
            calls.registration.push(args);
          },
          recordNotificationPermission: async (...args: any[]) => {
            calls.records.push(args);
          },
          unregisterPushDevice: async () => {
            calls.unregister++;
          },
        };
      if (name === "expo-notifications")
        return {
          IosAuthorizationStatus: { PROVISIONAL: 3 },
          setNotificationHandler: (handler: any) => {
            calls.handler = handler;
          },
          requestPermissionsAsync: async () => {
            calls.request++;
            return permission;
          },
          getExpoPushTokenAsync: async () => {
            calls.token++;
            return { data: "dummy-token" };
          },
          getLastNotificationResponseAsync: async () =>
            options.tap
              ? {
                  notification: {
                    request: {
                      identifier: "tap",
                      content: {
                        data: {
                          type: options.outstandingTap ? "outstanding-reminder" : "nudge",
                          deliveryId: "weekly",
                          nudgeId: "nudge",
                          url: "https://untrusted.invalid",
                        },
                      },
                    },
                  },
                }
              : null,
          clearLastNotificationResponseAsync: async () => {},
          addPushTokenListener: listener,
          addNotificationResponseReceivedListener: listener,
        };
      throw Error(name);
    },
  });
  exports.PushNotificationManager({
    userId: options.userId === undefined ? "dummy-user" : options.userId,
  });
  const cleanup = effects.map((fn) => fn());
  await settle();
  return { calls, foreground, cleanup: () => cleanup.forEach((fn) => fn?.()) };
}
{
  const f = await fixture("android");
  assert.equal(f.calls.handler, null);
  assert.equal(f.calls.permission, 0);
  assert.equal(f.calls.token, 0);
  assert.equal(f.calls.unregister, 1);
  f.cleanup();
}
{
  const f = await fixture("ios");
  assert.deepEqual(f.calls.errors, []);
  assert.equal(
    f.calls.request,
    0,
    "mounting never opens the permission dialog",
  );
  assert.deepEqual(f.calls.registration, [
    ["dummy-user", "dummy-token", "ios"],
  ]);
  const presentation = await f.calls.handler.handleNotification();
  assert.equal(presentation.shouldShowBanner, false);
  assert.equal(
    presentation.shouldPlaySound,
    false,
    "the single foreground presenter is NudgeToast",
  );
  f.foreground("active");
  await settle();
  assert.equal(f.calls.registration.length, 2);
  f.cleanup();
  assert.equal(f.calls.removals, 3);
}
for (const options of [
  { granted: false, undetermined: true },
  { granted: false },
  { master: false },
]) {
  const f = await fixture("ios", options);
  assert.equal(f.calls.request, 0);
  assert.equal(f.calls.token, 0);
  assert.equal(f.calls.unregister, 1);
  f.cleanup();
}
{
  const f = await fixture("ios", { userId: null });
  assert.equal(f.calls.permission, 0);
  f.cleanup();
  const simulator = await fixture("ios", { device: false });
  assert.equal(simulator.calls.token, 0);
  simulator.cleanup();
}
console.log(
  "Push policy: explicit opt-in only, no duplicate foreground system alert, preference/denial/provisional suppression, registration refresh and listener cleanup.",
);

for (const owned of [true, false]) {
  const f = await fixture("ios", { tap: true, owned });
  assert(
    f.calls.filters.some(
      ([key, value]) => key === "to_member_id" && value === "dummy-user",
    ),
  );
  assert.equal(
    f.calls.routes.length,
    owned ? 1 : 0,
    "a notification cannot open another user's nudge",
  );
  if (owned) {
    assert.equal(f.calls.routes[0].params.expenseId, "expense");
    assert.equal(f.calls.routes[0].params.householdId, "home");
    assert.equal(f.calls.routes[0].pathname, "/(tabs)/expenses");
  }
  f.cleanup();
}

{
  const f = await fixture("ios", { quiet: true });
  assert.equal(
    f.calls.registration.length,
    1,
    "preserve user-approved quiet notification delivery",
  );
  assert.equal(f.calls.request, 0);
  f.cleanup();
}

{
 const f=await fixture("ios",{master:false,outstanding:true});
 assert.equal(f.calls.registration.length,1,"SweetMate opt-in registers independently of housemate nudges");f.cleanup();
}
for(const owned of [true,false]){
 const f=await fixture("ios",{tap:true,outstandingTap:true,owned});
 assert(f.calls.filters.some(([key,value])=>key==='user_id'&&value==='dummy-user'));
 assert.equal(f.calls.routes.length,owned?1:0,"weekly push ownership verified before routing");
 if(owned)assert.equal(f.calls.routes[0],'/outstanding-reminders');f.cleanup();
}
