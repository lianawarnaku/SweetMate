export type SaveIssue = {
  key: string;
  label: string;
  phase: "pending" | "failed";
  failureMessage?: string;
  itemNames?: readonly string[];
  bannerDismissed?: boolean;
  attentionRequired?: boolean;
  actionLabel?: "Retry" | "Review";
  resolution?: { message: string; token: number };
};
type Entry = Omit<SaveIssue, "resolution"> & { token: number; retry: () => Promise<unknown>; resolution?: { message: string; run: () => Promise<unknown> } };
export type SaveFeedbackSnapshot = {
  scope: string;
  issues: readonly SaveIssue[];
  inlineKeys: readonly string[];
};

/** Ephemeral save feedback, isolated to the signed-in account and household. */
export class SaveFeedbackStore {
  private snapshot: SaveFeedbackSnapshot = {
    scope: "",
    issues: [],
    inlineKeys: [],
  };
  private entries = new Map<string, Entry>();
  private inlineKeys = new Set<string>();
  private dismissed = new Set<string>();
  private touchedDismissals = new Set<string>();
  private dismissalStorage?: { load: (scope: string) => Promise<string[]>; save: (scope: string, keys: string[]) => Promise<void> };
  private dismissalsLoaded = true;
  private storageQueue = Promise.resolve();
  private lastDismissalWrite = "";
  connectDismissalStorage(storage: NonNullable<SaveFeedbackStore["dismissalStorage"]>) {
    if (this.dismissalStorage) return;
    this.dismissalStorage = storage;
    this.loadDismissals();
  }
  private loadDismissals() {
    const scope = this.snapshot.scope;
    if (!scope || !this.dismissalStorage) return;
    this.dismissalsLoaded = false;
    const touched = this.touchedDismissals;
    void this.dismissalStorage.load(scope).then(keys => {
      if (this.snapshot.scope !== scope || touched !== this.touchedDismissals) return;
      keys.forEach(key => { if (!touched.has(key)) this.dismissed.add(key); });
    }).catch(() => {}).finally(() => {
      if (this.snapshot.scope !== scope || touched !== this.touchedDismissals) return;
      this.dismissalsLoaded = true;
      this.publish();
    });
  }
  private listeners = new Set<() => void>();
  private revision = 0;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.snapshot;
  setScope(scope: string) {
    if (scope === this.snapshot.scope) return;
    this.entries.clear();
    this.dismissed.clear();
    this.touchedDismissals = new Set();
    this.inlineKeys.clear();
    this.snapshot = { scope, issues: [], inlineKeys: [] };
    this.loadDismissals();
    this.emit();
  }
  private emit() {
    for (const listener of this.listeners) listener();
  }
  private publish() {
    if (this.dismissalStorage && this.dismissalsLoaded && this.snapshot.scope) {
      const storage = this.dismissalStorage, scope = this.snapshot.scope, keys = [...this.dismissed];
      const fingerprint = JSON.stringify([scope, keys]);
      if (fingerprint !== this.lastDismissalWrite) {
        this.lastDismissalWrite = fingerprint;
        this.storageQueue = this.storageQueue.then(() => storage.save(scope, keys)).catch(() => { this.lastDismissalWrite = ""; });
      }
    }
    this.snapshot = {
      scope: this.snapshot.scope,
      inlineKeys: [...this.inlineKeys],
      issues: [...this.entries.values()].map(
        ({ key, label, phase, failureMessage, itemNames, resolution, token, actionLabel, attentionRequired }) => ({
          key,
          label,
          phase,
          failureMessage,
          itemNames,
          actionLabel,
          attentionRequired,
          bannerDismissed: this.dismissed.has(key),
          ...(resolution ? { resolution: { message: resolution.message, token } } : {}),
        }),
      ),
    };
    this.emit();
  }
  dismiss(scope: string, keys: readonly string[]) {
    if (scope !== this.snapshot.scope) return;
    keys.forEach(key => { if (this.entries.has(key)) { this.dismissed.add(key); this.touchedDismissals.add(key); } });
    this.publish();
  }
  reportStatus(scope: string, key: string, label: string, message: string | null, retry: () => Promise<unknown>, actionLabel: "Retry" | "Review" = "Retry") {
    if (!scope || scope !== this.snapshot.scope) return;
    const prior = this.entries.get(key);
    if (!message) { this.discard(scope, key); return; }
    if (prior?.failureMessage === message) return;
    const retryStatus = async () => {
      const ticket = this.begin(scope, key, label, retryStatus, message, undefined, actionLabel);
      // A successful request alone is not a healthy service check. The live
      // source resolves this issue with reportStatus(null) after verification.
      try { await retry(); this.finish(ticket, true); }
      catch (error) { this.finish(ticket, true); throw error; }
    };
    const ticket = this.begin(scope, key, label, retryStatus, message, undefined, actionLabel);
    this.finish(ticket, true);
  }
  showInline(scope: string, key: string, visible: boolean) {
    if (scope !== this.snapshot.scope || this.inlineKeys.has(key) === visible)
      return;
    if (visible) this.inlineKeys.add(key);
    else this.inlineKeys.delete(key);
    this.publish();
  }
  begin(
    scope: string,
    key: string,
    label: string,
    retry: () => Promise<unknown>,
    failureMessage?: string,
    resolution?: { message: string; run: () => Promise<unknown> },
    actionLabel?: "Retry" | "Review",
    itemNames?: readonly string[],
  ) {
    if (!scope || this.snapshot.scope !== scope) return null;
    const token = ++this.revision;
    this.entries.set(key, {
      key,
      label,
      phase: "pending",
      attentionRequired: this.entries.get(key)?.attentionRequired ?? false,
      token,
      retry,
      failureMessage,
      itemNames,
      resolution,
      actionLabel,
    });
    this.publish();
    return { scope, key, token };
  }
  finish(ticket: ReturnType<SaveFeedbackStore["begin"]>, failed = false) {
    if (!ticket || ticket.scope !== this.snapshot.scope) return;
    const entry = this.entries.get(ticket.key);
    if (!entry || entry.token !== ticket.token) return;
    if (failed) { entry.phase = "failed"; entry.attentionRequired = true; }
    else { this.entries.delete(ticket.key); this.dismissed.delete(ticket.key); this.touchedDismissals.add(ticket.key); }
    this.publish();
  }
  discard(scope: string, key: string) {
    if (scope !== this.snapshot.scope) return;
    const changed = this.entries.delete(key) || this.dismissed.has(key);
    this.dismissed.delete(key);
    this.touchedDismissals.add(key);
    if (!changed) return;
    this.publish();
  }
  async run<T>(
    scope: string,
    key: string,
    label: string,
    retry: () => Promise<unknown>,
    work: () => Promise<T>,
    failureMessage?: string,
  ): Promise<T> {
    const ticket = this.begin(scope, key, label, retry, failureMessage);
    try {
      const result = await work();
      this.finish(ticket);
      return result;
    } catch (error) {
      this.finish(ticket, true);
      throw error;
    }
  }
  async resolve(scope: string, key: string, token: number) {
    const entry = this.entries.get(key);
    if (scope !== this.snapshot.scope || !entry || entry.token !== token || entry.phase !== "failed" || !entry.resolution) throw new Error("The saved-change review is no longer current. Reopen it.");
    entry.phase = "pending";
    this.publish();
    try {
      await entry.resolution.run();
      if (scope === this.snapshot.scope && this.entries.get(key) === entry) this.discard(scope, key);
    } catch (error) {
      if (scope === this.snapshot.scope && this.entries.get(key) === entry) { entry.phase = "failed"; this.publish(); }
      throw error;
    }
  }
  async retry(scope: string, key?: string) {
    if (!scope || scope !== this.snapshot.scope) return;
    const failed = [...this.entries.values()].filter(
      (entry) => entry.phase === "failed" && !entry.resolution && (key ? entry.key === key : !entry.key.startsWith("status:")),
    );
    await Promise.allSettled(
      failed.map((entry) => {
        // Callbacks begin a new ticket synchronously, so another Retry tap cannot
        // submit this same failed operation a second time.
        if (
          scope !== this.snapshot.scope ||
          this.entries.get(entry.key) !== entry ||
          entry.phase !== "failed"
        )
          return Promise.resolve();
        return entry.retry();
      }),
    );
  }
}
export const saveFeedback = new SaveFeedbackStore();

/** A stalled request must become retryable, never leave “Saving” indefinitely. */
export async function saveRequest<T>(
  request: (signal: AbortSignal) => PromiseLike<T>,
  timeoutMs = 20_000,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(request(controller.signal)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new Error("Saving timed out. Check your connection and retry."),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
