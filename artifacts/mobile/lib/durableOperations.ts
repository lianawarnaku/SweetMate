/** Write-ahead journal. Contains app data, never authorization headers or auth credentials. */
import type { JournalCoordination } from "./journalCoordination";
export type OperationRequest = {
  name: string;
  method: string;
  rpc: boolean;
  edge?: boolean;
  body: unknown;
  query: [string, string][];
  prefer: string;
  accept: string;
};
export type OperationResponse = { status: number; data: unknown };
export type PendingOperation = {
  id: string;
  request: OperationRequest;
  scope: string;
  fingerprint: string;
  lastAttemptFailed?: boolean;
  rejected?: boolean;
  conflict?: boolean;
  response?: OperationResponse;
  resolved?: boolean;
};
type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};
export const operationStorageKey = (userId: string) =>
  `sweetmate:operations:v1:${userId}`;
export class PendingOperationError extends Error {
  constructor() {
    super(
      "Saved on this device, but not synced. Use Retry when connected. Do not enter it again.",
    );
  }
}
function resource(request: OperationRequest): string {
  if (request.name === "batch" && Array.isArray(request.body)) return "batch:" + request.body.map(resource).sort().join(";");
  const body = request.body as Record<string, unknown> | null;
  const rows = Array.isArray(body) ? body : [body];
  const ids = rows.flatMap((row) =>
    typeof row?.id === "string" ? [row.id] : [],
  );
  if (!ids.length)
    for (const [key, value] of request.query)
      if (key === "id") {
        if (value.startsWith("eq.")) ids.push(value.slice(3));
        if (value.startsWith("in.("))
          ids.push(
            ...value
              .slice(4, -1)
              .split(",")
              .map((id) => id.replace(/^"|"$/g, "")),
          );
      }
  if (ids.length) return request.name + ":" + ids.sort().join("|");
  return (
    request.name +
    ":" +
    JSON.stringify(
      body &&
        Object.fromEntries(
          [
            "target_household_id",
            "target_chart_id",
            "task_id",
            "household_id",
            "member_id",
            "user_id",
            "section_key",
            "item_id",
            "category",
            "item",
            "key",
          ]
            .filter((key) => key in body)
            .map((key) => [key, body[key]]),
        ),
    )
  );
}
const fingerprint = (request: OperationRequest) =>
  JSON.stringify(request, (key, value) =>
    key === "updated_at" || key === "updatedAt" ? undefined :
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
        : value,
  );
function choreResources(request: OperationRequest): string[] {
  if (request.name === "batch" && Array.isArray(request.body)) return request.body.flatMap(choreResources);
  if (request.name !== "chores") return [];
  const body = Array.isArray(request.body) ? request.body : [request.body];
  const ids = body.flatMap(row => typeof row?.id === "string" ? [row.id] : []);
  if (ids.length) return ids.map(id => `chores:${id}`);
  return resource(request).slice("chores:".length).split("|").map(id => `chores:${id}`);
}
function permanentConstraintFailure(response: OperationResponse) {
  const data = response.data as { code?: unknown } | null;
  return response.status === 409 && typeof data?.code === "string" && /^23[A-Z0-9]{3}$/.test(data.code);
}
function completionConflict(response: OperationResponse) {
  const data = response.data as { code?: string; details?: string } | null;
  return response.status === 409 && data?.code === "PT409" && data.details === "SM_CHORE_CONFLICT";
}
export class DurableOperations {
  private tail: Promise<unknown> = Promise.resolve();
  private entries: PendingOperation[] = [];
  private loaded = false;
  private active = true;
  private options: {
    userId: string;
    storageKey?: string;
    storage: Storage;
    coordination?: JournalCoordination;
    makeId(): string;
    send(operation: PendingOperation): Promise<OperationResponse>;
    changed(operations: readonly PendingOperation[], saving: boolean): void;
  };
  constructor(options: DurableOperations["options"]) {
    this.options = options;
    this.unsubscribe = options.coordination?.subscribe?.(this.key, () => {
      if (this.active) void this.serial(() => this.load()).catch(() => {});
    });
  }
  private unsubscribe?: () => void;
  private get key() { return this.options.storageKey ?? operationStorageKey(this.options.userId); }
  private serial<T>(work: () => Promise<T>) {
    const locked = () => this.options.coordination
      ? this.options.coordination.exclusive(`${this.key}:storage`, async () => {
        this.loaded = false;
        await this.load();
        return work();
      }) : work();
    const result = this.tail.then(locked, locked);
    this.tail = result.catch(() => {});
    return result;
  }
  private async load() {
    if (this.loaded) return;
    const raw = await this.options.storage.getItem(
      this.options.storageKey ?? operationStorageKey(this.options.userId),
    );
    if (raw) {
      const value = JSON.parse(raw);
      if (
        value.version !== 1 ||
        !Array.isArray(value.operations) ||
        value.operations.some(
          (op: PendingOperation) =>
            !op ||
            typeof op.id !== "string" ||
            typeof op.scope !== "string" ||
            !op.scope.startsWith(`${this.options.userId}:`) ||
            typeof op.fingerprint !== "string" ||
            [op.rejected, op.conflict, op.resolved, op.lastAttemptFailed].some(value => value !== undefined && typeof value !== "boolean") ||
            (op.resolved === true && op.rejected !== true) ||
            (op.response !== undefined && (!op.response || !Number.isInteger(op.response.status) || !("data" in op.response))) ||
            !op.request ||
            !Array.isArray(op.request.query) ||
            typeof op.request.name !== "string" ||
            !["POST", "PATCH", "DELETE"].includes(op.request.method),
        )
      )
        throw new Error(
          "Saved changes could not be read. They remain on this device.",
        );
      this.entries = value.operations;
    } else this.entries = [];
    this.loaded = true;
    this.publish();
  }
  private publish() {
    if (this.active) this.options.changed(this.entries.filter(entry => !entry.resolved), this.saving);
  }
  private async persist(next: PendingOperation[]) {
    // Never send before storage confirms, and never discard before its removal is durable.
    await this.options.storage.setItem(
      this.options.storageKey ?? operationStorageKey(this.options.userId),
      JSON.stringify({ version: 1, operations: next }),
    );
    this.entries = next;
    this.publish();
  }
  private saving = false;
  private async drain(
    retryRejected: boolean,
    outcomes = new Map<string, OperationResponse>(),
  ) {
    for (const queued of [...this.entries]) {
      const operation = this.entries.find(entry => entry.id === queued.id);
      if (!operation) continue;
      if (!this.active) return outcomes;
      if (operation.resolved) continue;
      if (operation.conflict) continue; // Retry refreshes; it never rebases a rejected intent.
      if (operation.rejected && !retryRejected) continue;
      let response: OperationResponse;
      try {
        response = await this.options.send(operation);
      } catch {
        if (this.active) await this.serial(() => this.persist(this.entries.map(entry => entry.id === operation.id ? { ...entry, lastAttemptFailed: true } : entry)));
        return outcomes;
      }
      if (!this.active) return outcomes;
      if (response.status >= 200 && response.status < 300) {
        // If this storage write fails, keep the same ID. The server receipt makes a replay harmless.
        await this.serial(() =>
          this.persist(
            this.entries.filter((entry) => entry.id !== operation.id),
          ),
        );
        outcomes.set(operation.id, response);
        this.results.set(operation.id, response);
      } else if (completionConflict(response) || permanentConstraintFailure(response) || (
        response.status >= 400 &&
        response.status < 500 &&
        ![401, 408, 409, 429].includes(response.status)
      )) {
        const conflict = completionConflict(response);
        const resources = choreResources(operation.request);
        await this.serial(() =>
          this.persist(
            this.entries.map((entry, index, entries) => {
              const dependent = conflict && entry.scope === operation.scope && index >= entries.findIndex(value => value.id === operation.id) &&
                choreResources(entry.request).some(value => resources.includes(value));
              return entry.id === operation.id || dependent
                ? { ...entry, rejected: true, ...(conflict ? { conflict: true } : {}), response }
                : entry;
            }),
          ),
        );
        outcomes.set(operation.id, response);
        this.results.set(operation.id, response);
      } else {
        await this.serial(() => this.persist(this.entries.map(entry => entry.id === operation.id ? { ...entry, lastAttemptFailed: true } : entry)));
        return outcomes;
      }
    }
    return outcomes;
  }
  prepare(
    request: OperationRequest,
    scope: string,
  ): Promise<{ send: () => Promise<OperationResponse> }> {
    // Capture action-time content before waiting for either tab's storage lock.
    request = JSON.parse(JSON.stringify(request));
    // Append separately from network draining: a second tap must reach disk even while an earlier request is stalled.
    const appended = this.serial(async () => {
      await this.load();
      if (!scope.startsWith(`${this.options.userId}:`))
        throw new Error("Your account changed before this action was saved.");
      if (!this.active) throw new PendingOperationError();
      const signature = fingerprint(request);
      // Hydration can alternate the same snapshot and recurrence claims while
      // offline. Reuse their pending receipt rather than appending full copies.
      // Never collapse distinct chore actions, changed snapshots, or RPC order.
      let last = this.entries.at(-1);
      if (!request.rpc && ["household_states", "recurring_chore_occurrence_keys"].includes(request.name)) {
        for (let i = this.entries.length - 1; i >= 0; i--) {
          const candidate = this.entries[i];
          if (candidate.scope !== scope || candidate.resolved) continue;
          if (candidate.request.rpc) break;
          if (candidate.request.name === request.name) { last = candidate; break; }
        }
      }
      const existing =
        !last?.resolved && last?.scope === scope && fingerprint(last.request) === signature
          ? last
          : undefined;
      if (existing) {
        if (existing.conflict) throw new Error("This chore changed on another device. Refresh it before choosing complete or undo again.");
        if (existing.rejected)
          await this.persist(
            this.entries.map((entry) =>
              entry.id === existing.id ? { ...entry, rejected: false } : entry,
            ),
          );
        this.prepared.set(existing.id, existing);
        return existing.id;
      }
      const entry = {
        id: this.options.makeId(),
        request,
        scope,
        fingerprint: signature,
      };
      await this.persist([
        ...this.entries.map(old => old.rejected && old.scope === scope && resource(old.request) === resource(request)
          ? { ...old, resolved: true } : old),
        entry,
      ]);
      this.prepared.set(entry.id, entry);
      return entry.id;
    });
    return appended.then((id) => ({ send: () => this.flush(id) }));
  }
  submit(request: OperationRequest, scope: string): Promise<OperationResponse> {
    return this.prepare(request, scope).then((operation) => operation.send());
  }
  private network: Promise<unknown> = Promise.resolve();
  private flush(
    id?: string,
    retryRejected = false,
  ): Promise<OperationResponse> {
    const work = async () => {
      // Include all append jobs accepted before this send begins.
      await this.tail;
      if (this.options.coordination) await this.serial(() => this.load());
      if (!this.active) throw new PendingOperationError();
      this.saving = true;
      this.publish();
      let outcomes: Map<string, OperationResponse>;
      try {
        outcomes = await this.drain(retryRejected);
      } finally {
        this.saving = false;
        this.publish();
      }
      if (!id) return { status: 200, data: null };
      const outcome = outcomes.get(id);
      if (outcome) return outcome;
      // Another flush may already have acknowledged this operation. Its caller needs the original result,
      // so re-read the server receipt using the captured request rather than inventing a success result.
      const result = this.results.get(id);
      if (result) return result;
      const rejected = this.entries.find(entry => entry.id === id && entry.rejected);
      if (rejected?.response) return rejected.response;
      // Another tab may have drained our request. Read its stable receipt with
      // the original ID/request rather than inventing a successful response.
      const prepared = this.prepared.get(id);
      if (prepared && this.active && !this.entries.some(entry => entry.id === id)) {
        const receipt = await this.options.send(prepared);
        this.results.set(id, receipt);
        return receipt;
      }
      throw new PendingOperationError();
    };
    const locked = () => this.options.coordination
      ? this.options.coordination.exclusive(`${this.key}:network`, work) : work();
    const result = this.network.then(locked, locked);
    this.network = result.catch(() => {});
    return result;
  }
  private results = new Map<string, OperationResponse>();
  private prepared = new Map<string, PendingOperation>();
  async initialize() {
    await this.serial(() => this.load());
    await this.flush();
  }
  async retry(retryRejected = false) {
    await this.serial(() => this.load());
    await this.flush(undefined, retryRejected);
  }
  /** Archive only explicitly reviewed rejected attempts; retain their payloads. */
  archiveRejected(scope: string, ids: readonly string[]): Promise<void> {
    const work = () => this.serial(async () => {
      await this.load();
      if (!this.active || !scope.startsWith(`${this.options.userId}:`)) throw new Error("Your account changed. Reopen the saved-change review.");
      const selected = new Set(ids);
      if (!selected.size || [...selected].some(id => !this.entries.some(entry => entry.id === id && entry.scope === scope && entry.rejected && !entry.conflict && !entry.resolved))) {
        throw new Error("These saved changes have changed. Reopen the review before resolving them.");
      }
      await this.persist(this.entries.map(entry => selected.has(entry.id) ? { ...entry, resolved: true } : entry));
    });
    const locked = () => this.options.coordination ? this.options.coordination.exclusive(`${this.key}:network`, work) : work();
    const result = this.network.then(locked, locked);
    this.network = result.catch(() => {});
    return result;
  }
  dispose() {
    this.active = false;
    this.unsubscribe?.();
  }
  get pending() {
    return this.entries.filter(entry => !entry.resolved);
  }
}
