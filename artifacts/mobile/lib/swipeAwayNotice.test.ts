import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { shouldDismissNudge } from "./nudgeDisplay.ts";
import { SaveFeedbackStore } from "./saveFeedback.ts";
const compile = (file: string) => ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const jsx = (type: any, props: any) => ({ type, props });
for (const reduceMotion of [false, true]) {
  let dismissed = 0, handlers: any;
  const offsets: number[] = [], exports: any = {};
  runInNewContext(compile("components/SwipeAwayNotice.tsx"), { exports, require: (name: string) => {
    if (name === "react") return { useRef: (current: any) => ({ current }), useMemo: (fn: any) => fn() };
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "react-native") return { Animated: { Value: class { setValue(x: number) { offsets.push(x); } }, View: "AnimatedView" }, View: "View", Pressable: "Pressable", PanResponder: { create: (value: any) => { handlers = value; return { panHandlers: value }; } } };
    if (name === "@expo/vector-icons") return { Feather: "Feather" };
    if (name === "@/constants/colors") return { useTheme: () => ({}) };
    if (name === "@/hooks/useAccessibilityPreferences") return { useAccessibilityPreferences: () => ({ reduceMotion }) };
    if (name === "@/lib/nudgeDisplay") return { shouldDismissNudge };
    throw Error(name);
  } });
  const tree = exports.SwipeAwayNotice({ children: "Status", onDismiss: () => dismissed++ });
  assert(!handlers.onMoveShouldSetPanResponder(null, { dx: 10, dy: 35 }), "vertical scroll remains available");
  assert(handlers.onMoveShouldSetPanResponder(null, { dx: 35, dy: 10 }));
  handlers.onPanResponderMove(null, { dx: 35, dy: 1 });
  assert.equal(offsets.includes(35), !reduceMotion);
  handlers.onPanResponderRelease(null, { dx: 20, vx: 0 }); handlers.onPanResponderTerminate();
  assert.equal(dismissed, 0, "short and cancelled swipes do not dismiss");
  handlers.onPanResponderRelease(null, { dx: -100, vx: 0 });
  handlers.onPanResponderRelease(null, { dx: 100, vx: 0 });
  handlers.onPanResponderRelease(null, { dx: 15, vx: 0.8 });
  assert.equal(dismissed, 3, "both directions and deliberate flicks dismiss");
  tree.props.onAccessibilityAction({ nativeEvent: { actionName: "dismiss" } }); tree.props.children[1].props.onPress();
  assert.equal(dismissed, 5, "VoiceOver and close button dismiss");
}
const feedback = new SaveFeedbackStore(); feedback.setScope("member:home");
const exports: any = {}, refs: any[] = [], effects: any[] = [];
let cursor = 0, contextScope = "member:home";
runInNewContext(compile("components/OperationalNotice.tsx"), { exports, require: (name: string) => {
  if (name === "react") return {
    useSyncExternalStore: (_: any, get: any) => get(),
    useRef: (value: any) => { const i = cursor++; return refs[i] ??= { current: value }; },
    useEffect: (fn: any, deps: any[]) => { const i = cursor++; if (!effects[i] || deps.some((v, n) => v !== effects[i][n])) { effects[i] = deps; fn(); } },
  };
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "@/context/AppContext") return { useAppContextSelector: () => contextScope };
  if (name === "@/lib/saveFeedback") return { saveFeedback: feedback };
  if (name === "@/components/SaveFeedbackNotice") return { SaveFeedbackNotice: "Notice" };
  throw Error(name);
} });
const render = (message: string | null, pending = false) => { cursor = 0; return exports.OperationalNotice({ noticeKey: "google", label: "Google Calendar", message, pending, retry: async () => {} }); };
render("Connection unavailable"); feedback.dismiss("member:home", ["status:google"]); render(null, true);
assert.equal(feedback.getSnapshot().issues.length, 1, "checking again does not resolve the issue");
render("Connection unavailable"); assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, true);
render(null); assert.equal(feedback.getSnapshot().issues.length, 0, "healthy state resolves the alert");
render("Connection unavailable"); assert.equal(feedback.getSnapshot().issues[0].bannerDismissed, false, "a new incident may notify again");
contextScope = "other:home"; feedback.setScope(contextScope); render(null); assert.equal(feedback.getSnapshot().issues.length, 0);
console.log("Status notices: swipe, scroll cancellation, accessible dismissal, Reduce Motion, scope isolation and confirmed resolution passed.");
