import { sharedSnapshotFingerprint, withoutNormalizedCollections } from "./householdStatePayload.ts";
function assert(value: boolean, message: string) { if (!value) throw new Error(message); }
const payload = withoutNormalizedCollections({ chores: [1], expenses: [2], shoppingLists: [3], shoppingItems: [4], shoppingSyncMeta: {}, borrowItems: [5], roommates: [6], homeProfile: { housingType: "suite" }, homeLocation: { latitude: 1, longitude: 2, radius: 3 } });
assert(!("chores" in payload) && !("expenses" in payload) && !("borrowItems" in payload), "normalized entity collections must leave the blob payload");
assert(!("shoppingLists" in payload) && !("shoppingItems" in payload) && !("shoppingSyncMeta" in payload), "all shopping persistence fields must leave the blob payload");
assert("roommates" in payload && "homeProfile" in payload, "unmigrated household-global state must remain intact");
assert(!("homeLocation" in payload), "legacy coordinates must not be uploaded");
console.log("household state payload cleanup tests passed");

assert(sharedSnapshotFingerprint({a:{x:1,y:2},b:[1,2]})===sharedSnapshotFingerprint({b:[1,2],a:{y:2,x:1}}),"database object key ordering is semantically identical");
assert(sharedSnapshotFingerprint({a:[1,2]})!==sharedSnapshotFingerprint({a:[2,1]}),"meaningful array ordering remains distinct");
