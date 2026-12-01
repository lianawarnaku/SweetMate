import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as chips from "./setupChips.ts";

const code = ts.transpileModule(readFileSync("components/HomeSetupChoices.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: false },
}).outputText;
const jsx = (type: any, props: any) => ({ type, props });
const exports: any = {};
runInNewContext(code, { exports, require: (name: string) => {
  if (name === "react") return { default: {} };
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "react-native") return { Pressable: "Pressable", View: "View", Text: "Text", StyleSheet: { create: (v: any) => v, hairlineWidth: 1 } };
  if (name === "@expo/vector-icons") return { Feather: "Feather" };
  if (name === "@/constants/colors") return { useTheme: () => ({ mode: "dark", primary: "#eee", foreground: "#eee", mutedForeground: "#aaa", border: "#333", background: "#000", action: "#eee", actionForeground: "#111" }) };
  if (name === "@/lib/setupChips") return chips;
  throw Error(name);
} });
const changes: string[] = [];
const tiles = exports.HomeTypeChoices({ value: "suite", onChange: (key: string) => changes.push(key) });
assert.equal(tiles.props.accessibilityRole, "radiogroup");
const options = tiles.props.children;
assert.equal(options.length, 4, "every persisted home type must remain selectable");
assert.equal(options.filter((o: any) => o.props.accessibilityState.checked).length, 1);
for (const option of options) { assert.equal(option.props.accessibilityRole, "radio"); option.props.onPress(); }
assert.deepEqual(changes, ["traditional", "suite", "apartment", "other"], "visual redesign preserves exact server/draft enum values");
let toggles = 0;
for (const selected of [false, true]) {
  const row = exports.HomeInventoryChoice({ label: "Dishwasher", selected, onPress: () => toggles++ });
  assert.equal(row.props.accessibilityRole, "checkbox");
  assert.equal(row.props.accessibilityState.checked, selected);
  assert.equal(row.props.accessibilityLabel, "Dishwasher");
  row.props.onPress();
}
assert.equal(toggles, 2, "checking and unchecking delegate to the existing selection state");
const disabled = exports.HomeInventoryChoice({ label: "Custom saved item", selected: true, disabled: true, onPress: () => {} });
assert.equal(disabled.props.disabled, true);
assert.equal(disabled.props.accessibilityState.disabled, true);
assert.equal(disabled.props.accessibilityState.checked, true, "busy state does not clear a saved selection");
console.log("Home setup tiles preserve saved home types; checklist selection, unselection and busy states pass");
