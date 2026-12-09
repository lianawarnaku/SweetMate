import * as scheduleLifecycle from "./scheduleLifecycle.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { compactOverdueItems } from "./overdueDisplay.ts";
import { choreDefinitionId } from "./choreIdentity.ts";
import { isChoreActiveOnDay, choreLocalDateKey, choreScheduledDate, isChoreOverdue } from "./choreOccurrences.ts";
import { householdDateKey } from "./choreTimezone.ts";
import { localDateKey } from "./calendarItems.ts";
import { scheduleDateKey } from "./personalSchedule.ts";
import * as choreLifecycle from "./choreLifecycle.ts";
import * as chorePermissions from "./chorePermissions.ts";

type Element = { type: any; key?: string; props: Record<string, any> };
const children = (node: any): Element[] => !node || typeof node !== "object" || !node.props ? [] : [node, ...[node.props.children, node.props.ListHeaderComponent].flat(Infinity).flatMap(children)];
function fixture(savedList = false, savedDismissal = false, reduceMotion = false, calendarEntries: any[] = []) {
  const slots: any[] = [], effects: any[] = [], pending: Array<() => void> = [];
  let cursor = 0;
  const storage = new Map<string, string>();
  if (savedList) storage.set("sweetmate:pinch-list-view:v1:avery:home", "list");
  if (savedDismissal) storage.set("sweetmate:home-summary-dismissed:v1:home:avery", choreLocalDateKey(new Date()));
  const useState = (initial: any) => { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
    return [slots[index], (next: any) => { slots[index] = typeof next === "function" ? next(slots[index]) : next; }]; };
  const react = { useState, useRef: (value: any) => useState(() => ({ current: value }))[0], useMemo: (fn: any) => fn(), useCallback: (fn: any) => fn,
    useEffect: (effect: any, deps: any[]) => { const index = cursor++, prior = effects[index];
      if (prior && deps.every((value, j) => Object.is(value, prior.deps[j]))) return;
      pending.push(() => { prior?.cleanup?.(); effects[index] = { deps, cleanup: effect() }; }); } };
  const jsx = (type: any, props: any, key?: string) => ({ type, props, key });
  const motion: any = { duration: () => motion, delay: () => motion, easing: () => motion, reduceMotion: () => motion };
  const animation = { start: () => {}, stop: () => {} };
  class Value { value: number; constructor(value: number) { this.value = value; } setValue(value: number) { this.value = value; } addListener() { return "listener"; } removeListener() {} interpolate() { return 0; } }
  const context = { personalSchedule: { prefs: null, items: [], ready: true, loading: false, configured: false }, currentUserId: "avery", householdId: "home", householdTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone, activeSweet: {}, chores: [] as any[], roommates: [{ id: "avery", name: "Avery" }], expenses: [], shoppingLists: [], shoppingItems: [], pointsEnabled: false, isHost: true };
  const passthrough = (items: any) => items;
  const empty = () => [];
  const modules: Record<string, any> = {
    "@/lib/scheduleLifecycle": scheduleLifecycle,
    "@/hooks/useScheduleLifecycleNow": { useScheduleLifecycleNow: () => new Date() },
    "expo-linking": { getInitialURL: async () => null, addEventListener: () => ({remove() {}}), parse: () => ({queryParams: {}}) },
    "expo-crypto":{randomUUID:()=>"personal-fixture-id"},
    react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "react-native": { View: "NativeView", Text: "Text", TouchableOpacity: "Button", Modal: "Modal", KeyboardAvoidingView: "Keyboard", Animated: { Value, View: "AnimatedView", timing: () => animation, spring: () => animation }, Dimensions: { get: () => ({ width: 390, height: 844 }) }, PanResponder: { create: () => ({ panHandlers: {} }) }, Platform: { OS: "ios" }, StyleSheet: { create: passthrough, absoluteFill: {}, hairlineWidth: 1 }, LayoutAnimation: { configureNext: () => {}, Presets: { easeInEaseOut: {} } } },
    "react-native-reanimated": { default: { View: "ReanimatedView", FlatList: "NativeFlatList" }, Easing: { out: passthrough, cubic: {} }, LinearTransition: motion, Keyframe: class { duration() { return motion; } }, FadeIn: motion, ReduceMotion: { System: "system" } },
    "@expo/vector-icons": { Feather: "Icon" }, "expo-haptics": { impactAsync: async () => {}, selectionAsync: async () => {} }, "expo-router": { router: {} },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 59, bottom: 34 }) },
    "react-native-gesture-handler": { GestureDetector: "GestureDetector", Gesture: { Pinch: () => ({ onEnd: () => ({ runOnJS: () => ({}) }) }) } },
    "@react-native-async-storage/async-storage": { default: { getItem: async (key: string) => storage.get(key) ?? null, setItem: async (key: string, value: string) => { storage.set(key, value); } } },
    "@/components/AppPopupProvider": { useAppPopup: () => ({ showPopup: () => {} }) },
    "@/components/MyDayRow": { MyDayRow: "MyDayRow", myDayRowStyles: {} },
    "@/context/AppContext": { useAppContextSelector: (select: any) => select(context) },
    "@/constants/colors": { useTheme: () => ({ primary: "#ffffff" }) },
    "@/constants/designTokens": { spacing: { md: 12, lg: 16 }, motion: { standard: 220 }, radii: { card: 22 }, typography: {} },
    "@/constants/featureAvailability": { isPointsVisible: () => false },
    "@/hooks/useAccessibilityPreferences": { useAccessibilityPreferences: () => ({ reduceMotion }) },
    "@/hooks/useScreenChoreLifecycleNow": { useScreenChoreLifecycleNow: () => new Date() },
    "@/hooks/useCompletionFeedback": { useCompletionFeedback: () => ({ completingIds: new Set(), cancelCompletion: () => {}, holdCompletion: () => {} }) },
    "@/hooks/useHomeSections": { useHomeSections: () => ({ expandedHomeSections: { schedule: true, "my-chores": true, shopping: true }, toggleSection: () => {} }) },
    "@/hooks/useFloatingWeekCalendar": { useFloatingWeekCalendar: () => ({ height: 170, onScroll: () => {}, onCalendarLayout: () => {}, spacerStyle: {}, floatingStyle: {} }) },
    "@/hooks/useModalDismissal": { useModalDismissal: () => ({ dismiss: () => {} }) },
    "@/hooks/useDraggableSheet": { useDraggableSheet: () => ({}) },
    "@/lib/homeFocus": { isHomeCaughtUp: () => true, selectUpNextChore: () => undefined },
    "@/lib/upcomingChores": { upcomingHouseholdChores: empty },
    "@/lib/choreLifecycle": choreLifecycle,
    "@/lib/chorePermissions": chorePermissions,
    "@/lib/choreOccurrences": { isChoreActiveOnDay, choreLocalDateKey, choreScheduledDate, isChoreOverdue },
    "@/lib/choreTimezone": { householdDateKey },
    "@/lib/personalSchedule": { scheduleDateKey },
    "@/lib/calendarItems": { deriveCalendarItems: () => calendarEntries, groupCalendarItemsByDate: (items: any[]) => new Map([[choreLocalDateKey(new Date()), items]]), localDateKey },
    "@/lib/overdueDisplay": { compactOverdueItems },
    "@/lib/choreIdentity": { choreDefinitionId },
    "@/lib/externalTasks": { getExternalTaskDestination: async () => null },
    "@/lib/runtimeDiagnostics": { reportRuntimeError: () => {} },
    "@/lib/haptics": { tapLight: () => {}, success: () => {} },
  };
  const load = (file: string) => {
    const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: false, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    const output: any = {};
    runInNewContext(code, { exports: output, Date, Map, Set, Promise, JSON, Math, setTimeout, clearTimeout, require: (name: string) => {
      if (name in modules) return modules[name];
      if (name.startsWith("@/components/")) { const key = name.split("/").at(-1)!; return { [key]: key, useFloatingActionMetrics: () => ({ scrollBottomPadding: 100 }) }; }
      if (name.startsWith("@/lib/")) return {};
      throw Error(`Unexpected screen dependency ${name}`);
    } });
    return output;
  };
  modules["@/hooks/useHomeSummaryDismissal"] = load("hooks/useHomeSummaryDismissal.ts");
  modules["@/lib/pinchListView"] = { resolvePinchView: () => "list" };
  modules["@/components/PinchListView"] = load("components/PinchListView.tsx");
  modules["@/components/HomeCalendarPresentation"] = load("components/HomeCalendarPresentation.tsx");
  const screen = load("app/(tabs)/index.tsx").default;
  const render = () => { cursor = 0; const tree = screen(); pending.splice(0).forEach(fn => fn()); return tree; };
  const all = () => children(render());
  const summary = () => all().find(node => typeof node.type === "function" && node.type.name === "TodayFocusCard");
  const list = () => all().find(node => node.type === "NativeFlatList")!;
  const attached = () => all().filter(node => node.props.testID === "home-attached-week-calendar");
  const calendarSections = () => all().filter(node => typeof node.type === "function" && node.type.name === "HomeCalendarSection");
  const inlineCalendar = () => calendarSections().some(node => !node.props.dismissed);
  return { render, all, summary, list, attached, inlineCalendar, context, storage };
}
async function settle() { for (let i = 0; i < 20; i++) await Promise.resolve(); }
{
  const f = fixture(); f.render(); await settle();
  const before = f.list(); assert(f.summary()); assert(f.inlineCalendar());
  f.summary()!.props.onDismiss();
  assert.equal(f.summary(), undefined, "X removes the summary in the real home screen");
  assert.equal(f.inlineCalendar(), false, "X must remove the active Calendar divider/card branch");
  assert.equal(f.attached().length, 1, "X mounts one attached calendar under the greeting");
  assert.notEqual(f.list().key, before.key, "the native VirtualizedList header cell must be replaced, not reused with the old calendar subtree");
}
{
  const f = fixture(true); f.render(); await settle(); f.render();
  assert.equal(f.summary(), undefined, "restoring compact/list mode hides the summary");
  assert.equal(f.inlineCalendar(), false, "a saved compact layout must not leave the horizontal Calendar bar/card active");
  assert.equal(f.attached().length, 1, "restored compact mode uses the same attached calendar as pressing X");
}
{
  const f = fixture(false, true); f.render(); await settle(); f.render();
  assert.equal(f.summary(), undefined);
  assert.equal(f.inlineCalendar(), false);
  assert.equal(f.attached().length, 1, "a cold launch with today's dismissal must restore the header");
}
{
  const f = fixture(false, false, true); f.render(); await settle();
  f.summary()!.props.onDismiss();
  assert.equal(f.summary(), undefined);
  assert.equal(f.attached().length, 1, "reduced motion cannot block the header transition");
}
{
  const f = fixture(); f.render(); await settle(); f.summary()!.props.onDismiss(); await settle();
  const previous = f.list().key;
  f.context.householdId = "second-home"; f.render(); await settle();
  assert(f.summary(), "a different household restores its own summary choice");
  assert.equal(f.attached().length, 0);
  assert.notEqual(f.list().key, previous, "another household cannot reuse the previous household's native header cell");
  f.context.householdId = "home"; f.render(); await settle();
  assert.equal(f.attached().length, 1, "returning to the first household restores its saved header");
}
{
  const f = fixture();
  const now = new Date(), yesterday = new Date(now.getTime() - 86400000);
  const finished = { id: "finished-today", title: "Finished today", assignedTo: "avery", householdId: "home", completed: true, completedAt: now.toISOString(), dueDate: now.toISOString(), scheduledDate: householdDateKey(now, f.context.householdTimezone) };
  f.context.chores = [finished]; f.render(); await settle();
  assert.equal(f.summary()!.props.completedCount, 1, "completed work must remain in today's progress numerator");
  assert.equal(f.summary()!.props.totalCount, 1, "checking off the last chore must show 1/1, not 0/0");
  f.context.chores = [{ ...finished, completed: false, completedAt: undefined }];
  assert.equal(f.summary()!.props.remainingCount, 1);
  assert.equal(f.summary()!.props.completedCount, 0);
  assert.equal(f.summary()!.props.totalCount, 1, "undoing completion keeps the total stable");
  f.context.chores = [{ ...finished, completedAt: yesterday.toISOString() }];
  assert.equal(f.summary()!.props.totalCount, 0, "yesterday's completion must not inflate today's progress");
  f.context.chores = [{ ...finished, skippedAt: now.toISOString() }];
  assert.equal(f.summary()!.props.totalCount, 0, "skipped occurrences are not completed work");
}
console.log("Full home screen passes calendar transitions, saved preferences, household switching and stable completed/undone progress totals.");

{
  const entries = Array.from({length: 9},(_,i)=>({id:`calendar-${i}`,title:`Scheduled chore ${i+1}`,type:'chore',date:choreLocalDateKey(new Date()),projected:true}));
  const f=fixture(false,false,false,entries); f.render(); await settle();
  f.all().find(node=>node.props.accessibilityLabel==='Show monthly calendar')!.props.onPress();
  const displayed=f.all().filter(node=>node.type==='Text' && entries.some(entry=>entry.title===node.props.children));
  assert.equal(displayed.length,9,'tapping a calendar day must display every chore beyond the former five-item limit');
  assert(displayed.every(node=>node.props.numberOfLines===undefined),'full chore names must wrap instead of truncating');
}

// A retained Home tab must reveal work undone in Group, even if Home was left
// on Completed or a different calendar date. The shared snapshot is the input.
const selectHomeFilter = (f: ReturnType<typeof fixture>, label: string) => {
  const action = f.all().find(node => node.props.accessibilityLabel === label);
  assert(action, label); action.props.onPress(); f.render();
};
for (const destination of ["today", "future", "archived", "skipped"] as const) {
  const f = fixture();
  const now = new Date(), due = new Date(now);
  if (destination === "future") due.setDate(due.getDate() + 2);
  if (destination === "archived") due.setDate(due.getDate() - 9);
  const completed = { id: "undone-in-group", title: "Undo me", householdId: "home", assignedTo: "avery", completed: true, completedAt: now.toISOString(), dueDate: due.toISOString(), scheduledDate: choreLocalDateKey(due), updatedAt: now.toISOString() };
  f.context.chores = [completed]; f.render(); await settle();
  selectHomeFilter(f, "Show items completed in the last 24 hours");
  f.context.chores = [{ ...completed, completed: false, completedAt: undefined, ...(destination === "skipped" ? { skippedAt: now.toISOString() } : {}) }];
  f.render(); f.render();
  assert.equal(f.list().props.data.length, 1, `${destination}: undo in Group restores a visible My Sweet row instead of leaving Home on Completed`);
  assert.equal(f.list().props.data[0].id, completed.id);
  assert.equal(f.list().props.data[0].completed, false);
}
{
  const f = fixture(), now = new Date();
  const own = { id: "own", title: "Own", householdId: "home", assignedTo: "avery", dueDate: now.toISOString(), completed: false };
  const peer = { ...own, id: "peer", assignedTo: "blake", completed: true, completedAt: now.toISOString() };
  f.context.chores = [own, peer]; f.render(); await settle();
  selectHomeFilter(f, "Show items completed in the last 24 hours");
  f.context.chores = [own, { ...peer, completed: false, completedAt: undefined }];
  f.render(); f.render();
  assert.equal(f.list().props.data.length, 0, "undoing another person's chore never inserts it in your personal list or switches your filter");
}
console.log("Home reveals own undone work in Today, its future date or Archive, without leaking another member's chores.");

{
 const f = fixture(), now = new Date(), future = new Date(now); future.setDate(future.getDate() + 2);
 f.context.chores = [{ id: "finished-early", householdId: "home", assignedTo: "avery", title: "Finished early", completed: true, completedAt: now.toISOString(), dueDate: future.toISOString(), scheduledDate: choreLocalDateKey(future) }];
 f.render(); await settle(); selectHomeFilter(f, "Show items completed in the last 24 hours");
 assert.equal(f.list().props.data.length, 1, "a future chore completed early in Group is still in My Sweet Completed for its actual 24-hour window");
}
{
 const f = fixture(), now = new Date(), due = new Date(now); due.setDate(due.getDate() - 2);
 const rows = Array.from({length: 5}, (_, i) => ({ id: `late-${i}`, householdId: "home", assignedTo: "avery", title: `Late ${i}`, completed: i === 4, completedAt: i === 4 ? now.toISOString() : undefined, dueDate: due.toISOString(), scheduledDate: choreLocalDateKey(due) }));
 f.context.chores = rows; f.render(); await settle();
 assert.equal(f.list().props.data.length, 3, "ordinary overdue compaction is active in the real screen fixture");
 f.context.chores = rows.map(row => row.id === "late-4" ? {...row, completed: false, completedAt: undefined} : row);
 f.render(); f.render();
 assert(f.list().props.data.some((row: any) => row.id === "late-4"), "the reopened chore is not tucked behind Show all or a repeated-title cap");
}

{
 const now = new Date(), expired = new Date(now.getTime() - 86400000 - 1);
 const entries = ["expired", "recent"].map(id => ({ id: `calendar:${id}`, sourceId: id, occurrenceId: id, type: "chore", title: id, date: choreLocalDateKey(now), completed: true }));
 const f = fixture(false, false, false, entries);
 f.context.chores = entries.map(item => ({ id: item.sourceId, title: item.title, householdId: "home", assignedTo: "avery", dueDate: now.toISOString(), completed: true, completedAt: (item.sourceId === "expired" ? expired : now).toISOString() }));
 const calendarRows = f.all().filter(node => node.props.accessibilityLabel?.startsWith("Open "));
 assert(!calendarRows.some(node => node.props.accessibilityLabel.includes("expired")), "expired completed chore cannot leak through the personal calendar's date markers or selected-day rows");
}
