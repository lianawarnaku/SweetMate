import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as lifecycle from "./choreLifecycle.ts";
import { advanceScheduledDate } from "./choreSchedule.ts";
import { householdDateKey, householdDueDate } from "./choreTimezone.ts";
import type { Chore } from "../context/AppContext";
let clock = new Date("2026-12-06T17:00:00Z"), cursor = 0, focus: () => void, foreground: (state: string) => void;
const slots: any[] = [], effects: any[] = [], pending: Array<() => void> = [], timers = new Map<number, { ms: number; fn: () => void }>();
let nextTimer = 0;
const exports: any = {};
const runtime: any = {
  exports, Date,
  setTimeout: (fn: () => void, ms: number) => { timers.set(++nextTimer, { fn, ms }); return nextTimer; }, clearTimeout: (id: number) => timers.delete(id),
  require: (name: string) => {
    if (name === "react") return {
      useState: (initial: any) => { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial; return [slots[i], (value: any) => slots[i] = typeof value === "function" ? value(slots[i]) : value]; },
      useCallback: (fn: any) => fn,
      useEffect: (fn: any, deps: any[]) => { const i = cursor++, prior = effects[i]; if (!prior || deps.some((v, n) => v !== prior.deps[n])) pending.push(() => { prior?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; }); },
    };
    if (name === "expo-router") return { useFocusEffect: (fn: () => void) => { focus = fn; } };
    if (name === "react-native") return { AppState: { addEventListener: (_: string, fn: any) => { foreground = fn; return { remove: () => {} }; } } };
    if (name === "@/lib/choreClock") return { choreNow: () => new Date(clock) };
    if (name === "@/lib/choreLifecycle") return lifecycle;
    if (name === "@/lib/choreTimezone") return { householdDateKey, householdDueDate };
    if (name === "@/lib/choreSchedule") return { advanceScheduledDate };
    throw Error(name);
  },
};
const compile = (path: string) => ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
runInNewContext(compile("hooks/useChoreLifecycleNow.ts"), runtime);
const core = exports.useChoreLifecycleNow, originalRequire = runtime.require;
runtime.require = (name: string) => name === "@/hooks/useChoreLifecycleNow" ? { useChoreLifecycleNow: core } : originalRequire(name);
runInNewContext(compile("hooks/useScreenChoreLifecycleNow.ts"), { ...runtime });
const chore: Chore = { id: "done", title: "Done", householdId: "home", assignedTo: "me", dueDate: "2026-12-06T14:00:00Z", completed: true, completedAt: "2026-12-05T17:01:00Z", points: 10, category: "other" };
let chores = [chore];
const render = () => { cursor = 0; const now = exports.useScreenChoreLifecycleNow(chores, "America/New_York"); pending.splice(0).forEach(fn => fn()); return now; };
render(); render();
assert.equal([...timers.values()][0].ms, 60_025, "refresh is scheduled for the exact completion deadline before midnight");
clock = new Date("2026-12-06T17:01:00.025Z"); [...timers.values()][0].fn();
assert(!lifecycle.isRecentlyCompleted(chore, render()), "a mounted tab hides completion when its timer fires");
clock = new Date("2026-12-07T05:00:00Z"); focus!(); render();
assert.equal(render().getTime(), clock.getTime(), "returning to a retained tab refreshes household day and expired completions");
clock = new Date("2026-12-08T05:00:00Z"); foreground!("active");
assert.equal(render().getTime(), clock.getTime(), "foreground recovery does not depend on background timers firing");
clock = new Date("2026-12-09T05:00:00Z"); chores = [...chores]; render();
assert.equal(render().getTime(), clock.getTime(), "a changed cloud/cache snapshot uses the current clock rather than yesterday's retained value");
console.log("Lifecycle clock: exact expiry, tab focus, household midnight, foreground and snapshot recovery passed.");
