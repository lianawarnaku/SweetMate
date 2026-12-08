import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Execute the actual remote-state callback: a server score update can arrive
// before the acknowledgement clears the household save indicator.
const ast = ts.createSourceFile("context.tsx", readFileSync("context/AppContext.tsx", "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let callback = "";
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "applySharedState" && node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0].getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
assert(callback);
let members = [{ id: "a", points: 15, weeklyPoints: 15 }];
let pending = true;
const emptyShopping = { listVersions: {}, itemVersions: {}, deletedLists: {}, deletedItems: {} };
const bindings: any = {
  exports: {}, activeUserIdRef: { current: "a" }, activeSetupHouseholdRef: { current: "home" },
  canonicalPointsRevisionRef: { current: { scope: "", revision: -1 } },
  choresTableReadyRef: { current: true }, choresRef: { current: [] },
  saveFeedback: { getSnapshot: () => ({ scope: "a:home", issues: pending ? [{ key: "household-state" }] : [] }) },
  memberMetadataRef: { current: new Map() }, setRoommates: (update: any) => { members = update(members); },
  shoppingSyncMetaRef: { current: emptyShopping }, EMPTY_SHOPPING_SYNC_META: emptyShopping,
  shoppingListsTableReadyRef: { current: true }, shoppingItemsTableReadyRef: { current: true }, sharedBorrowTableReadyRef: { current: true },
  applyRemoteCustomTasks: () => false, applyingRemoteRef: { current: false }, setShoppingSyncMeta: () => {},
};
runInNewContext(ts.transpileModule(`exports.apply=${callback}`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, bindings);
const apply = bindings.exports.apply;
apply({ roommates: [{ id: "a", points: 10, weeklyPoints: 10 }] });
assert.equal(members[0].points, 15, "legacy snapshot cannot overwrite an outstanding optimistic save");
apply({ chorePointsRevision: 2, roommates: [{ id: "a", points: 22, weeklyPoints: 22 }, { id: "outsider", points: 999 }] });
assert.equal(members[0].points, 22, "server accounting must apply even before save acknowledgement");
assert.equal(members.length, 1, "score snapshots cannot add membership identities");
pending = false;
apply({ chorePointsRevision: 1, roommates: [{ id: "a", points: 15 }] });
assert.equal(members[0].points, 22, "late older server balance cannot roll back newer accounting");
apply({ roommates: [{ id: "a", points: 10 }] });
assert.equal(members[0].points, 22, "unversioned cache cannot replace canonical balances");
apply({ chorePointsRevision: 3, roommates: [{ id: "a", points: 17, weeklyPoints: 17 }] });
assert.equal(members[0].points, 17, "a newer reversal may legitimately lower balances");
bindings.activeSetupHouseholdRef.current = "other";
apply({ chorePointsRevision: 0, roommates: [{ id: "a", points: 4, weeklyPoints: 4 }] });
assert.equal(members[0].points, 4, "revision comparisons are scoped to the account/household");
console.log("Canonical score projection passes pending-save delivery, out-of-order responses, legacy cache, undo, scope and membership guards.");

// Before normalized hydration, old household caches need the same version guard.
bindings.choresTableReadyRef.current = false;
bindings.setChores = (rows: any[]) => { bindings.choresRef.current = rows; };
const undone = { id: "one", completed: false, completionRevision: 4, updatedAt: "2026-12-05T12:00:00Z" };
bindings.choresRef.current = [undone];
apply({ chores: [{ ...undone, completed: true, completionRevision: undefined, updatedAt: "2026-12-07T12:00:00Z" }] });
assert.equal(bindings.choresRef.current[0].completed, false, "an old whole-household cache cannot re-check a newer undo");
apply({ chores: [{ ...undone, completed: true, completionRevision: 5, updatedAt: "2026-12-04T12:00:00Z" }] });
assert.equal(bindings.choresRef.current[0].completed, true, "a genuine newer completion wins despite an older device clock");
