import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const code = ts.transpileModule(readFileSync(resolve(process.cwd(), "components/AuthGate.tsx"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: false },
}).outputText;
function fixture(sessionLoading = false) {
  const state: any[] = [], effects: any[] = [], timers = new Set<() => void>();
  let cursor = 0, effectIndex = 0;
  let householdRetries = 0, sessionRetries = 0;
  const context = { householdId: "real-household", householdLoading: false, householdError: null as string | null,
    preferencesLoaded: false, preferencesOnboardingPending: false, householdSetupStep: null,
    refreshHousehold: () => householdRetries++ };
  const props = { children: "APP", session: { user: { id: "liana" } }, sessionLoading, onRetrySession: () => sessionRetries++ };
  const react = {
    useState: (initial: any) => { const slot = cursor++; if (!(slot in state)) state[slot] = initial; return [state[slot], (next: any) => state[slot] = typeof next === "function" ? next(state[slot]) : next]; },
    useEffect: (run: () => any, deps: any[]) => { const slot = effectIndex++, old = effects[slot]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) { old?.cleanup?.(); effects[slot] = { deps, cleanup: run() }; } },
  };
  const jsx = (type: any, props: any) => ({ type, props });
  const exports: any = {};
  runInNewContext(code, { exports, setTimeout: (fn: () => void, ms: number) => { assert.equal(ms, 15000); timers.add(fn); return fn; }, clearTimeout: (fn: () => void) => timers.delete(fn), require: (name: string) => {
    if (name === "react") return { ...react, default: react };
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "react-native") return { Pressable: "Pressable", Text: "Text", View: "View", StyleSheet: { create: (v: any) => v } };
    if (name === "@/context/AppContext") return { useAppContext: () => context };
    if (name === "@/constants/colors") return { useTheme: () => ({}) };
    return Object.fromEntries(["HouseTransition", "HouseholdSetupScreen", "PreferencesOnboardingScreen", "SignInScreen"].map(k => [k, k]));
  } });
  return { context, props, render: () => { cursor = 0; effectIndex = 0; return exports.AuthGate(props); }, expire: () => { for (const fn of [...timers]) fn(); }, counts: () => ({ householdRetries, sessionRetries }) };
}
const f = fixture();
assert.equal(f.render().props.loading, true);
f.expire();
const recovery = f.render();
assert.equal(recovery.props.loading, false, "a blocked preference load must reveal recovery rather than loop the house logo");
assert.match(recovery.props.children.props.message, /saved data has not been cleared/);
recovery.props.children.props.onRetry();
assert.equal(f.counts().householdRetries, 1);
assert.equal(f.render().props.loading, true, "retry keeps protected content gated until restoration succeeds");
f.context.preferencesLoaded = true;
assert.equal(f.render().props.children, "APP");
const auth = fixture(true);auth.render();auth.expire();auth.render().props.children.props.onRetry();
assert.equal(auth.counts().sessionRetries, 1, "stalled auth retries the singleton session lookup");
assert.equal(auth.counts().householdRetries, 0);
const denied = fixture();denied.context.householdError = "Temporary connection error";
assert.equal(denied.render().props.loading, false, "a known membership failure must not hide behind preference readiness");
assert.equal(denied.render().props.children.props.message, "Temporary connection error");
console.log("Startup recovery preserves readiness gates, exposes timeouts, and retries the blocked stage");
