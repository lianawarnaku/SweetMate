import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const code = ts.transpileModule(
  readFileSync("lib/notificationDevice.native.ts", "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: false,
    },
  },
).outputText;
for (const deniedAlready of [false, true]) {
  let requests = 0,
    opened = 0,
    saved = 0,
    observed = "";
  const exports: any = {};
  const status = {
    granted: false,
    canAskAgain: !deniedAlready,
    status: deniedAlready ? "denied" : "undetermined",
    ios: { status: 0 },
  };
  runInNewContext(code, {
    exports,
    Set,
    require: (name: string) => {
      if (name === "react-native")
        return {
          Platform: { OS: "ios" },
          Linking: {
            openSettings: async () => {
              opened++;
            },
          },
        };
      if (name === "expo-device") return { isDevice: true };
      if (name === "expo-notifications")
        return {
          IosAuthorizationStatus: { PROVISIONAL: 3 },
          getPermissionsAsync: async () => status,
          requestPermissionsAsync: async (args: any) => {
            assert(args.ios.allowAlert && args.ios.allowSound);
            requests++;
            status.status = "denied";
            status.canAskAgain = false;
            return status;
          },
        };
      if (name === "./notificationPreferences")
        return {
          notificationPreferences: {
            save: async () => {
              saved++;
              return true;
            },
            setPermission: (value: string) => {
              observed = value;
            },
          },
        };
      throw Error(name);
    },
  });
  await exports.checkNotificationPermission();
  assert.equal(requests, 0, "checking permission never requests it");
  assert.equal(saved, 0);
  await exports.enableNotifications();
  assert.equal(saved, 1);
  assert.equal(requests, deniedAlready ? 0 : 1);
  assert.equal(opened, deniedAlready ? 1 : 0);
  assert.equal(
    observed,
    "disabled",
    "declining permission remains a valid outcome",
  );
}
console.log(
  "Notification permission dialog opens only after explicit enable; denied permission routes to Settings and is never forced on.",
);
