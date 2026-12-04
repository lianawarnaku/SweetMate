import assert from "node:assert/strict";
import { migrateOperationStorage } from "./browserOperationStorage.ts";

const key = "sweetmate:operations:v1:owner";
const original = JSON.stringify({ version: 1, operations: [{ id: "original-receipt", request: { body: { title: "Unsynced chore" } } }] });
for (const failedWrite of [1, 2, 0]) {
  const local = new Map([[key, original]]), disk = new Map<string, string>();
  let writes = 0;
  const storage = migrateOperationStorage({
    getItem: async k => local.get(k) ?? null,
    setItem: async () => { throw Error("localStorage quota exceeded"); },
    removeItem: async k => { local.delete(k); },
  }, {
    getItem: async k => disk.get(k) ?? null,
    setItem: async (k,v) => { if (++writes === failedWrite) throw Error("Commit failed"); disk.set(k,v); },
  });
  if (failedWrite) {
    await assert.rejects(storage.getItem(key));
    assert.equal(local.get(key), original, "failed migration must retain the legacy queue unchanged");
  } else {
    assert.equal(await storage.getItem(key), original);
    assert.equal(disk.get(`legacy-backup:${key}`), original);
    assert.equal(local.has(key), false, "legacy bytes may be freed only after both commits");
    const largeQueue = "x".repeat(6 * 1024 * 1024);
    await storage.setItem(key, largeQueue);
    assert.equal(await storage.getItem(key), largeQueue, "new journal bypasses the exhausted localStorage quota");
    assert.equal(disk.get(`legacy-backup:${key}`), original, "new writes never overwrite the migration backup");
    assert.equal(await storage.getItem("sweetmate:operations:v1:another-user"), null);
  }
}
const bad = new Map([[key, "not-json"]]);
const malformed = migrateOperationStorage({ getItem: async k=>bad.get(k)??null, setItem: async()=>{}, removeItem:async k=>{bad.delete(k);} }, {getItem:async()=>null,setItem:async()=>{throw Error("must not write malformed data");}});
await assert.rejects(malformed.getItem(key));assert.equal(bad.get(key),"not-json");
console.log("Browser journal migration retains original IDs/payloads and backups, survives failed commits, and bypasses full localStorage.");
