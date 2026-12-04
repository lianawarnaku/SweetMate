export type JournalCoordination = {
  exclusive<T>(name: string, work: () => Promise<T>): Promise<T>;
  subscribe?(storageKey: string, listener: () => void): () => void;
};

/** Locks release automatically on tab termination. Never emulate these with
 * expiring localStorage leases: a suspended tab can outlive such a lease. */
export function browserJournalCoordination(): JournalCoordination {
  return {
    exclusive: (name, work) => {
      const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
      if (!locks) return Promise.reject(new Error("This browser cannot safely coordinate saved changes across tabs. Use a supported browser before saving."));
      return locks.request(`sweetmate-journal:${name}`, { mode: "exclusive" }, work);
    },
    subscribe: (key, listener) => {
      const changed = (event: StorageEvent) => {
        if (event.key === null || event.key.includes(key)) listener();
      };
      window.addEventListener("storage", changed);
      const channel = typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("sweetmate-operation-journal") : undefined;
      if (channel) channel.onmessage = event => { if (event.data === key) listener(); };
      return () => { window.removeEventListener("storage", changed); channel?.close(); };
    },
  };
}
