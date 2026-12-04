import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";
import type {
  OutstandingItem,
  OutstandingSettings,
} from "./outstandingReminders";
type State = {
  userId: string | null;
  ready: boolean;
  busy: boolean;
  error: string;
  items: OutstandingItem[];
  settings: OutstandingSettings;
};
let state: State = {
  userId: null,
  ready: false,
  busy: false,
  error: "",
  items: [],
  settings: {
    expenses: false,
    borrowing: false,
    timezone: "UTC",
    eligible_after: "",
  },
};
let generation = 0;
let refreshId = 0;
const listeners = new Set<() => void>();
function publish(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function useOutstandingReminders() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}
async function mutate(name: string, args: Record<string, unknown>) {
  const user = state.userId,
    scope = generation;
  if (!user || state.busy || !state.ready)
    throw new Error("Reminders are still loading. Please try again.");
  ++refreshId;
  publish({ busy: true, error: "" });
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    if (scope === generation && user === state.userId)
      publish({
        items: data.items,
        settings: data.settings,
        busy: false,
        ready: true,
      });
  } catch {
    if (scope === generation)
      publish({
        busy: false,
        error: "Could not save your reminder change. Please try again.",
      });
    throw new Error("Could not save your reminder change. Please try again.");
  }
}
export const outstandingReminders = {
  getSnapshot: () => state,
  subscribe,
  async setUser(userId: string | null) {
    if (state.userId === userId) return;
    generation++;
    publish({
      userId,
      ready: false,
      busy: false,
      error: "",
      items: [],
      settings: {
        expenses: false,
        borrowing: false,
        timezone: "UTC",
        eligible_after: "",
      },
    });
    if (userId) await this.refresh();
  },
  async refresh() {
    const user = state.userId,
      scope = generation,
      id = ++refreshId;
    if (!user || state.busy) return;
    try {
      const { data, error } = await supabase.rpc("get_outstanding_reminders", {
        p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      if (error) throw error;
      if (user === state.userId && scope === generation && id === refreshId)
        publish({
          items: data.items,
          settings: data.settings,
          ready: true,
          error: "",
        });
    } catch {
      if (scope === generation && id === refreshId)
        publish({
          error: "Outstanding reminders could not load. Please try again.",
        });
    }
  },
  async save(
    patch: Partial<Pick<OutstandingSettings, "expenses" | "borrowing">>,
  ) {
    await mutate("set_outstanding_reminders", {
      p_expenses: patch.expenses ?? state.settings.expenses,
      p_borrowing: patch.borrowing ?? state.settings.borrowing,
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    });
  },
  async snooze(item: OutstandingItem) {
    await mutate("snooze_outstanding_reminder", {
      p_kind: item.kind,
      p_item_id: item.id,
    });
  },
};
