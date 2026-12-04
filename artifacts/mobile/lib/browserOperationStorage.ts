export type OperationStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

/** The adapter resolves writes only after the IndexedDB transaction commits. */
export function indexedOperationStorage(): OperationStorage {
  let opening: Promise<IDBDatabase> | undefined;
  const database = () => opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("sweetmate-saved-operations", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("journals");
    request.onerror = () => { opening = undefined; reject(request.error); };
    request.onblocked = () => { opening = undefined; reject(new Error("Close older SweetMate tabs and retry saving.")); };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
  });
  async function transaction(key: string, value?: string): Promise<string | null> {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("journals", value === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("journals");
      const request = value === undefined ? store.get(key) : store.put(value, key);
      tx.oncomplete = () => resolve(value === undefined ? request.result ?? null : null);
      tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Your saved changes could not be stored. Retry before closing SweetMate."));
      tx.onerror = () => { /* onabort handles failed commits, including quota errors. */ };
    });
  }
  return {
    getItem: key => transaction(key),
    setItem: async (key, value) => { await transaction(key, value); },
  };
}

/** Called under the journal's existing cross-tab storage lock. Retain the old
 * bytes as an IndexedDB backup before freeing the small localStorage quota. */
export function migrateOperationStorage(
  legacy: OperationStorage & { removeItem(key: string): Promise<void> },
  durable: OperationStorage,
  notify: (key: string) => void = () => {},
): OperationStorage {
  return {
    async getItem(key) {
      const saved = await durable.getItem(key);
      if (saved !== null) return saved;
      const previous = await legacy.getItem(key);
      if (previous === null) return null;
      // Keep malformed journals reviewable; never clear them on a parse failure.
      const parsed = JSON.parse(previous);
      if (parsed.version !== 1 || !Array.isArray(parsed.operations)) throw new Error("Saved changes could not be read. They remain on this device.");
      await durable.setItem(`legacy-backup:${key}`, previous);
      await durable.setItem(key, previous);
      await legacy.removeItem(key);
      return previous;
    },
    async setItem(key, value) {
      await durable.setItem(key, value);
      notify(key);
    },
  };
}
