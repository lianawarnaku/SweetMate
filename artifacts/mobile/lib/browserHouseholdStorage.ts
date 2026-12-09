export type CacheStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
};
// Only large household snapshots move. Auth, preferences, journals and outboxes
// retain their own adapters and formats. Native storage is unchanged.
const isSnapshot = (key: string) => /^sweetmate:user:[^:]+:sweet:[^:]+:(state|private-borrows:v1)$/.test(key);
export function migrateHouseholdStorage<T extends CacheStorage>(legacy: T, cache: CacheStorage) {
  const locks = new Map<string, Promise<unknown>>();
  const serial = <R>(key: string, fn: () => Promise<R>): Promise<R> => {
    const task = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    locks.set(key, task);
    void task.finally(() => { if (locks.get(key) === task) locks.delete(key); }).catch(() => {});
    return task;
  };
  return {
    ...legacy,
    getItem: (key: string) => !isSnapshot(key) ? legacy.getItem(key) : serial(key, async () => {
      const saved = await cache.getItem(key);
      if (saved !== null) return saved;
      const previous = await legacy.getItem(key);
      if (previous !== null) {
        // Resolve the IDB commit before freeing the localStorage bytes.
        await cache.setItem(key, previous);
        await legacy.removeItem(key);
      }
      return previous;
    }),
    setItem: (key: string, value: string) => !isSnapshot(key) ? legacy.setItem(key, value) : serial(key, async () => {
      await cache.setItem(key, value);
      await legacy.removeItem(key);
    }),
    removeItem: (key: string) => !isSnapshot(key) ? legacy.removeItem(key) : serial(key, async () => {
      await cache.removeItem(key); await legacy.removeItem(key);
    }),
    async multiRemove(keys: readonly string[]) {
      for (const key of keys) {
        if (isSnapshot(key)) await serial(key, async () => { await cache.removeItem(key); await legacy.removeItem(key); });
        else await legacy.removeItem(key);
      }
    },
    async getAllKeys() { return [...new Set([...await legacy.getAllKeys(), ...await cache.getAllKeys()])]; },
  };
}

export function indexedHouseholdStorage(): CacheStorage {
  let opening: Promise<IDBDatabase> | undefined;
  const database = () => opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('sweetmate-household-cache', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onerror = () => { opening = undefined; reject(request.error); };
    request.onblocked = () => { opening = undefined; reject(new Error('Close older SweetMate tabs and try again.')); };
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); opening = undefined; }; resolve(db); };
  });
  const transact = async (mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<any> => {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('snapshots', mode), request = action(tx.objectStore('snapshots'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? request.error ?? new Error('Household cache could not be stored.'));
      tx.onerror = () => {};
    });
  };
  return {
    getItem: async key => (await transact('readonly', store => store.get(key))) ?? null,
    setItem: async (key, value) => { await transact('readwrite', store => store.put(value, key)); },
    removeItem: async key => { await transact('readwrite', store => store.delete(key)); },
    getAllKeys: async () => (await transact('readonly', store => store.getAllKeys())).map(String),
  };
}
