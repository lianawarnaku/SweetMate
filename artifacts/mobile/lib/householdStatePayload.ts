const NORMALIZED_KEYS = [
  "chores",
  "expenses",
  "shoppingLists",
  "shoppingItems",
  "shoppingSyncMeta",
  "borrowItems",
] as const;

/** Remove collections whose canonical storage is now a normalized table. */
export function withoutNormalizedCollections<T extends object>(state: T) {
  const payload = { ...state } as Record<string, unknown>;
  NORMALIZED_KEYS.forEach((key) => delete payload[key]);
  // Ignore obsolete coordinates from old caches; never upload them again.
  delete payload.homeLocation;
  return payload;
}

/** Postgres JSON objects may arrive in a different key order on each client. */
export function sharedSnapshotFingerprint(state: object): string {
  return JSON.stringify(state, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value,
  );
}
