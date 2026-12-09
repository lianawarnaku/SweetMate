import {
  DurableOperations,
  type OperationRequest,
  type PendingOperation,
} from "./durableOperations";
import { saveFeedback, saveRequest } from "./saveFeedback";
import type { JournalCoordination } from "./journalCoordination";

export const MUTATION_TABLES = [
  "chores",
  "household_states",
  "household_preferences",
  "shopping_lists",
  "shopping_items",
  "shared_borrow_items",
  "private_borrow_items",
  "sweet_essential_item_assignments",
  "nudges",
  "item_difficulty",
  "member_task_preferences",
  "household_members",
  "recurring_chore_occurrence_keys",
  "chore_chart_restart_notifications",
] as const;
export const MUTATION_RPCS = [
  "finish_household_setup",
  "update_generated_task_settings",
  "create_household",
  "join_household",
  "leave_household",
  "delete_household",
  "remove_household_member",
  "save_sweet_essential_shortlist",
  "seed_item_difficulty",
  "replace_proposed_chart",
  "cancel_proposed_charts",
  "submit_chore_chart_review",
  "approve_proposed_chart",
  "force_approve_proposed_chart",
  "restart_chore_chart_review",
  "apply_approved_chore_chart",
  "create_household_random_task",
  "claim_household_random_task",
  "configure_household_schedule",
  "set_schedule_busy_sharing",
  "update_personal_schedule_task",
  "redeem_household_invite",
  "manage_household_invites",
  "create_household_reinvitation",
  "revoke_household_reinvitation",
] as const;
const EDGE_MUTATIONS = [
  "submit-feedback",
  "calendar/add-chore",
  "calendar/disconnect",
];
// Day changes require current server membership/week checks and an acknowledged
// response. They are idempotent and retried explicitly, never replayed offline
// into a later weekly window.
// Private task writes require an acknowledged, owner-only revision check; retries reuse the task ID.
// Reminder preferences and snoozes require server acknowledgement; never replay stale snoozes.
const BYPASS_RPCS = [
  "get_outstanding_reminders", "set_outstanding_reminders", "snooze_outstanding_reminder",
  "mutate_private_personal_task",
  "save_chore_day_preferences", "move_chore_planned_day",
  "get_expense_guests", "ensure_expense_guest",
  "initialize_notification_preferences", "acknowledge_received_nudge", "record_notification_permission", "get_notification_preferences", "set_notification_preferences", "get_household_notification_status", "send_expense_nudge",
  "mutate_expense", "mutate_expense_net",
  "register_push_device",
  "unregister_push_device",
  "get_household_chart_review",
  "get_household_random_tasks",
  "get_household_chart_completion",
  "get_household_schedule_activity",
  "get_household_invitations",
];
function rejectedNames(request: OperationRequest): string[] {
  if (request.name === "batch" && Array.isArray(request.body)) return request.body.flatMap(rejectedNames);
  const rows = Array.isArray(request.body) ? request.body : [request.body];
  return rows.flatMap(row => {
    const value = row?.name ?? row?.title ?? row?.entry?.name ?? row?.entry?.title;
    return typeof value === "string" && value.trim() ? [value.trim().slice(0, 100)] : [];
  });
}
const supportedRequest = (request: OperationRequest): boolean => {
  if (request.edge)
    return request.method === "POST" && EDGE_MUTATIONS.includes(request.name);
  if (request.name === "batch")
    return (
      request.rpc &&
      request.method === "POST" &&
      Array.isArray(request.body) &&
      request.body.length <= 20 &&
      request.body.every(
        (step) =>
          !(["batch", "join_household", "redeem_household_invite"].includes(step?.name)) && !step?.edge && supportedRequest(step),
      )
    );
  return request.rpc
    ? request.method === "POST" &&
        MUTATION_RPCS.includes(request.name as (typeof MUTATION_RPCS)[number])
    : ["POST", "PATCH", "DELETE"].includes(request.method) &&
        MUTATION_TABLES.includes(
          request.name as (typeof MUTATION_TABLES)[number],
        );
};
type Session = { userId: string; accessToken: string };
const errorResponse = (message: string, status = 503) =>
  new Response(JSON.stringify({ code: "SM_PENDING", message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
export function createDurableMutationFetch(options: {
  baseUrl: string;
  anonKey: string;
  fetcher: typeof fetch;
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
  };
  makeId(): string;
  coordination?: JournalCoordination;
}) {
  const functionsRoot = `${options.baseUrl.replace(/\/$/, "")}/functions/v1/`;
  const root = `${options.baseUrl.replace(/\/$/, "")}/rest/v1/`;
  let session: Session | null = null,
    engine: DurableOperations | null = null;
  let generation = 0,
    initialized: Promise<void> | null = null;
  let operations: readonly PendingOperation[] = [],
    saving = false;
  let firstLoad = true,
    coldIds = new Set<string>(),
    loadError = false;
  const recoveryListeners = new Set<() => void>();
  let knownConflicts = new Set<string>();
  const tickets = new Map<string, ReturnType<typeof saveFeedback.begin>>();
  const reviewSignatures = new Map<string, string>();
  let lastFeedbackScope = "";
  const show = () => {
    const scope = saveFeedback.getSnapshot().scope;
    const groups = new Map<
      string,
      { label: string; operations: PendingOperation[] }
    >();
    for (const op of operations.filter((op) => op.scope === scope)) {
      const req = op.request;
      let key = req.name,
        label = "Household";
      if (req.name === "household_states") key = "household-state";
      if (req.name === "chores") label = "Chores";
      if (req.name === "batch" && Array.isArray(req.body) && req.body.some(step => step.name === "chores")) {
        key = "chore-completion";
        label = "Chores";
      }
      if (req.name.startsWith("shopping_")) label = "Shopping";
      if (req.name.includes("borrow")) {
        label = "Borrowing";
        if (req.name === "private_borrow_items")
          key = `private-borrow:${(req.body as { id?: string })?.id ?? "records"}`;
      }
      if (req.edge)
        label = req.name === "submit-feedback" ? "Feedback" : "Google Calendar";
      if (req.name === "update_personal_schedule_task") {
        label = "Google schedule";
        key = `schedule:${(req.body as { task_id?: string })?.task_id}`;
      }
      const group = groups.get(key) ?? { label, operations: [] };
      group.operations.push(op);
      groups.set(key, group);
    }
    if (loadError && scope.startsWith(`${session?.userId}:`))
      groups.set("operation-storage", {
        label: "Saved changes",
        operations: [],
      });
    for (const [key, ticket] of tickets)
      if (!groups.has(key)) {
        saveFeedback.finish(ticket);
        tickets.delete(key);
        reviewSignatures.delete(key);
      }
    for (const [key, group] of groups) {
      const conflict = group.operations.some(op => op.conflict);
      const rejected =
        group.operations.some((op) => op.rejected) ||
        key === "operation-storage";
      const reviewable = group.operations.length > 0 && group.operations.every(op => {
        const data = op.response?.data as { code?: string } | null;
        return op.rejected && !op.conflict && (data?.code === "SM_BATCH_REJECTED" || /^23[A-Z0-9]{3}$/.test(data?.code ?? ""));
      });
      const ids = group.operations.map(op => op.id);
      const ownGeneration = generation;
      const names = [...new Set(group.operations.flatMap(op => rejectedNames(op.request)))];
      const reviewMessage = `${names.length ? `Items: ${names.slice(0, 4).join(", ")}${names.length > 4 ? ", …" : ""}.\n\n` : ""}${ids.length} rejected ${ids.length === 1 ? "attempt" : "attempts"} could not be saved. Keep the household’s currently saved data and stop retrying these attempts? Their original details stay archived on this device. No household records will be deleted. You can re-enter a corrected change if needed.`;
      // Background refresh/foreground retry publishes the same rejected journal
      // repeatedly. Keep its confirmation valid until the reviewed attempts change.
      const reviewSignature = JSON.stringify([generation, scope, group.operations.map(op => [op.id, op.fingerprint, (op.response?.data as { code?: string } | null)?.code]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]);
      const existingTicket = tickets.get(key);
      const existingIssue = saveFeedback.getSnapshot().issues.find(issue => issue.key === key);
      if (reviewable && existingTicket && reviewSignatures.get(key) === reviewSignature &&
          existingIssue?.resolution?.token === existingTicket.token) continue;
      const ticket = saveFeedback.begin(
        scope,
        key,
        group.label,
        () => retry(true),
        key === "operation-storage"
          ? "Saved changes could not be read. They remain on this device. Retry to check again."
          : conflict
            ? "This chore changed on another device. Refreshing saved state; check it before choosing complete or undo again. Retry refreshes without replaying the conflict."
          : reviewable
            ? `${group.label} has a rejected saved change. Review it to keep the household’s saved data and stop retrying.`
          : rejected
            ? "This change was rejected. Retry after checking your access and settings."
            : "Saved on this device. Retry to sync your changes.",
        reviewable ? { message: reviewMessage, run: async () => {
          if (generation !== ownGeneration || saveFeedback.getSnapshot().scope !== scope) throw new Error("Your account or household changed. Reopen the review.");
          await getEngine().archiveRejected(scope, ids);
          recoveryListeners.forEach(listener => listener());
        } } : undefined,
        undefined,
        names,
      );
      tickets.set(key, ticket);
      if (reviewable) reviewSignatures.set(key, reviewSignature);
      else reviewSignatures.delete(key);
      // Being queued is not a failed save. Only an observed failed attempt
      // (or a server rejection) should display a warning.
      if (rejected || (!saving && group.operations.some(op => op.lastAttemptFailed))) saveFeedback.finish(ticket, true);
    }
  };
  saveFeedback.subscribe(() => {
    const scope = saveFeedback.getSnapshot().scope;
    if (lastFeedbackScope === scope) return;
    lastFeedbackScope = scope;
    tickets.clear();
    reviewSignatures.clear();
    show();
  });
  const setSession = (next: Session | null) => {
    if (next?.userId === session?.userId) {
      session = next;
      return;
    }
    session = next;
    ++generation;
    engine?.dispose();
    engine = null;
    initialized = null;
    operations = [];
    saving = false;
    tickets.clear();
    reviewSignatures.clear();
    firstLoad = true;
    coldIds = new Set();
    loadError = false;
    knownConflicts = new Set();
  };
  const getEngine = () => {
    if (!session)
      throw new Error("Sign in again before syncing saved changes.");
    if (engine) return engine;
    const userId = session.userId,
      ownGeneration = generation;
    engine = new DurableOperations({
      userId,
      storage: options.storage,
      coordination: options.coordination,
      makeId: options.makeId,
      changed: (next, active) => {
        if (ownGeneration !== generation) return;
        if (firstLoad) {
          firstLoad = false;
          coldIds = new Set(next.map((op) => op.id));
        }
        const newlyConflicted = next.some(op => op.conflict && !knownConflicts.has(op.id));
        // Only startup-fenced writes need a full household reload after a peer
        // confirms them. Reloading on every live acknowledgement makes multiple
        // tabs rehydrate and enqueue snapshots back and forth indefinitely.
        const peerDrained = operations.some(op => coldIds.has(op.id) && !op.rejected && !next.some(entry => entry.id === op.id));
        next.filter(op => op.conflict).forEach(op => knownConflicts.add(op.id));
        operations = next;
        saving = active;
        show();
        if (newlyConflicted || (peerDrained && !active)) Promise.resolve().then(() => {
          if (ownGeneration === generation) recoveryListeners.forEach(listener => listener());
        });
      },
      send: async (operation) => {
        if (!supportedRequest(operation.request))
          return {
            status: 400,
            data: {
              message:
                "This saved operation is unsupported. Its record has been kept for review.",
            },
          };
        if (generation !== ownGeneration || session?.userId !== userId)
          throw new Error("Account changed.");
        const response = await saveRequest((signal) =>
          options.fetcher(
            operation.request.edge
              ? `${functionsRoot}${operation.request.name}`
              : `${root}rpc/execute_app_operation`,
            {
              method: "POST",
              headers: {
                apikey: options.anonKey,
                Authorization: `Bearer ${session!.accessToken}`,
                "Content-Type": "application/json",
                "x-sweetmate-chore-policy": "single-obligation-v1",
                "x-sweetmate-completion-policy": "completion-cas-v1",
              },
              body: JSON.stringify(
                operation.request.edge
                  ? operation.request.body
                  : {
                      operation_id: operation.id,
                      operation_request: operation.request,
                    },
              ),
              signal,
            },
          ),
        );
        const data = await response.json().catch(() => null);
        if (!response.ok)
          return {
            status: data?.code === "PGRST202" ? 503 : response.status,
            data,
          };
        if (operation.request.edge) return { status: response.status, data };
        if (!data || typeof data.status !== "number" || !("data" in data))
          throw new Error("Save receipt was not returned.");
        return data;
      },
    });
    return engine;
  };
  const initialize = () => {
    if (!session) return Promise.resolve();
    if (!initialized)
      initialized = getEngine()
        .initialize()
        .then(() => {
          loadError = false;
          show();
        })
        .catch(() => {
          loadError = true;
          show();
        });
    return initialized;
  };
  const retry = async (retryRejected = false) => {
    if (!session) return;
    await initialize();
    const hadPending = operations.length > 0;
    try {
      await getEngine().retry(retryRejected);
      loadError = false;
      show();
    } catch {
      loadError = true;
      show();
      return;
    }
    if (hadPending && !operations.some((op) => !op.rejected))
      for (const listener of recoveryListeners) listener();
  };
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const edge =
      url.href.startsWith(functionsRoot) &&
      EDGE_MUTATIONS.includes(
        url.pathname.slice(new URL(functionsRoot).pathname.length),
      );
    if (!url.href.startsWith(root) && !edge)
      return options.fetcher(input, init);
    const original =
      typeof input === "object" && "method" in input ? input : undefined;
    const method = (init?.method ?? original?.method ?? "GET").toUpperCase();
    const path = url.pathname.slice(
        new URL(edge ? functionsRoot : root).pathname.length,
      ),
      rpc = !edge && path.startsWith("rpc/"),
      name = rpc ? path.slice(4) : path;
    // These canonical account/access reads choose the household and expose its
    // recovery controls. They do not replace saved household content. Waiting
    // for the journal here can strand startup behind the very save it must show.
    // Keep RLS/auth headers and errors unchanged; mutations and content reads
    // still use the normal journal/recovery barriers below.
    if ((["GET", "HEAD"].includes(method) && !rpc &&
        ["household_members", "households"].includes(name)) ||
        (rpc && method === "POST" && ["initialize_notification_preferences", "acknowledge_received_nudge", "get_notification_preferences", "set_notification_preferences", "get_household_notification_status", "record_notification_permission"].includes(name))) {
      return options.fetcher(input, init);
    }
    if (
      ["GET", "HEAD"].includes(method) ||
      (rpc && BYPASS_RPCS.includes(name))
    ) {
      await initialize();
      // A cold server snapshot must not erase unsynced local intent and then write it back as a new change.
      // Writes remain on disk; reconnect and Retry will re-open these reads after acknowledgement.
      if (
        (loadError ||
          operations.some((op) => coldIds.has(op.id) && !op.rejected)) &&
        !["GET", "HEAD"].includes(method)
      )
        return options.fetcher(input, init);
      if (
        loadError ||
        operations.some((op) => coldIds.has(op.id) && !op.rejected)
      )
        return errorResponse(
          "Saved changes are waiting to sync. Use Retry to refresh this household.",
        );
      return options.fetcher(input, init);
    }
    if (
      (!edge &&
        (rpc
          ? !MUTATION_RPCS.includes(name as (typeof MUTATION_RPCS)[number])
          : !MUTATION_TABLES.includes(
              name as (typeof MUTATION_TABLES)[number],
            ))) ||
      !["POST", "PATCH", "DELETE"].includes(method)
    )
      return errorResponse(
        "This save is not supported by the pending-operation journal.",
        400,
      );
    if (!session) return errorResponse("Sign in again before saving.", 401);
    const headers = new Headers(init?.headers ?? original?.headers);
    const body =
      init?.body ?? (original ? await original.clone().text() : undefined);
    let parsed: unknown;
    try {
      parsed = body ? JSON.parse(String(body)) : null;
    } catch {
      return errorResponse("The save request could not be read.", 400);
    }
    const requestToken = headers.get("authorization")?.replace(/^Bearer /i, "");
    if (requestToken !== session.accessToken) {
      try {
        const subject = JSON.parse(
          atob(
            (requestToken ?? "")
              .split(".")[1]
              .replace(/-/g, "+")
              .replace(/_/g, "/"),
          ),
        ).sub;
        if (subject !== session.userId)
          return errorResponse(
            "Your account changed. Reopen this page before saving.",
            401,
          );
      } catch {
        return errorResponse(
          "Your account changed. Reopen this page before saving.",
          401,
        );
      }
    }
    const payload = (Array.isArray(parsed) ? parsed[0] : parsed) as Record<
      string,
      unknown
    > | null;
    const household = payload?.household_id ?? payload?.target_household_id;
    const feedbackScope = saveFeedback.getSnapshot().scope;
    const scope =
      typeof household === "string"
        ? `${session.userId}:${household}`
        : feedbackScope.startsWith(`${session.userId}:`)
          ? feedbackScope
          : `${session.userId}:account`;
    const request: OperationRequest = {
      name,
      rpc,
      ...(edge ? { edge: true } : {}),
      method,
      body: parsed,
      query: [...url.searchParams],
      prefer: headers.get("prefer") ?? "",
      accept: headers.get("accept") ?? "",
    };
    try {
      const pending = getEngine().submit(request, scope);
      const signal = init?.signal ?? original?.signal;
      let result;
      if (!signal) result = await pending;
      else {
        let onAbort: () => void = () => {};
        try {
          result = await Promise.race([
            pending,
            new Promise<never>((_, reject) => {
              onAbort = () =>
                reject(
                  new Error("Saved on this device. Retry to confirm the save."),
                );
              if (signal.aborted) onAbort();
              else signal.addEventListener("abort", onAbort, { once: true });
            }),
          ]);
        } finally {
          signal.removeEventListener("abort", onAbort);
        }
      }
      return new Response(
        result.data === null ? null : JSON.stringify(result.data),
        {
          status: result.status,
          headers: { "Content-Type": "application/json" },
        },
      );
    } catch (error) {
      return errorResponse(
        error instanceof Error
          ? error.message
          : "Saved on this device. Retry to sync.",
      );
    }
  };
  const assertScope = (scope: string) => {
    if (!session || !scope.startsWith(`${session.userId}:`))
      throw new Error("Your account changed. Reopen this page before saving.");
  };
  const prepareRpc = (name: string, body: unknown, scope: string) => {
    assertScope(scope);
    if (!MUTATION_RPCS.includes(name as (typeof MUTATION_RPCS)[number]))
      return Promise.reject(new Error("Unsupported saved action."));
    return getEngine().prepare(
      {
        name,
        rpc: true,
        method: "POST",
        body,
        query: [],
        prefer: "",
        accept: "",
      },
      scope,
    );
  };
  const submitBatch = (steps: OperationRequest[], scope: string) => {
    assertScope(scope);
    return getEngine().submit(
      {
        name: "batch",
        rpc: true,
        method: "POST",
        body: steps,
        query: [],
        prefer: "",
        accept: "",
      },
      scope,
    );
  };
  return {
    fetch: fetcher,
    setSession,
    initialize,
    retry,
    prepareRpc,
    submitBatch,
    subscribeRecovery(listener: () => void) {
      recoveryListeners.add(listener);
      return () => {
        recoveryListeners.delete(listener);
      };
    },
    get pending() {
      return operations;
    },
  };
}
