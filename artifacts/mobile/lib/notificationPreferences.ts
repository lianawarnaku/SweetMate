import { useSyncExternalStore } from "react";
import { supabase } from "./supabase";
import {
  defaultNotificationPreferences,
  type NotificationPermission,
  type NotificationPreferences,
} from "./notificationPolicy";
let state = {
  userId: null as string | null,
  preferences: defaultNotificationPreferences(),
  ready: false,
  busy: false,
  error: "",
  deviceError: "",
  openedNudges: [] as string[],
  permission: "checking" as NotificationPermission,
};
let revision = 0;
const listeners = new Set<() => void>();
function publish(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}
export function useNotificationPreferences() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => state,
    () => state,
  );
}
export const notificationPreferences = {
  getSnapshot: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  async setUser(userId: string | null) {
    if (state.userId === userId) return;
    ++revision;
    publish({
      userId,
      preferences: defaultNotificationPreferences(),
      ready: false,
      error: "",
      deviceError: "",
      busy: false,
      openedNudges: [],
      permission: "checking",
    });
    if (userId) await this.refresh();
  },
  async refresh() {
    const userId = state.userId;
    if (!userId || state.busy) return;
    const request = ++revision;
    try {
      let { data, error } = await supabase.rpc("get_notification_preferences");
      if (state.userId !== userId || request !== revision) return;
      if (error) throw error;
      if (!data) {
        const created = await supabase.rpc(
          "initialize_notification_preferences",
          { p_timezone: defaultNotificationPreferences().timezone },
        );
        if (state.userId !== userId || request !== revision) return;
        if (created.error) throw created.error;
        data = created.data;
      }
      publish({
        preferences: { ...defaultNotificationPreferences(), ...data },
        ready: true,
        error: "",
      });
    } catch {
      if (state.userId === userId && request === revision)
        publish({
          ready: false,
          error:
            "Notification settings could not load. Retry to check your saved preferences.",
        });
    }
  },
  async save(patch: Partial<NotificationPreferences>) {
    const userId = state.userId;
    if (!userId || !state.ready || state.busy) return false;
    ++revision;
    const preferences = { ...state.preferences, ...patch };
    publish({ busy: true, error: "" });
    try {
      const { data, error } = await supabase.rpc(
        "set_notification_preferences",
        { p_preferences: patch },
      );
      if (state.userId !== userId) return false;
      if (error) throw error;
      publish({ preferences: { ...preferences, ...data }, busy: false });
      return true;
    } catch {
      if (state.userId === userId)
        publish({
          busy: false,
          error:
            "Could not save notification settings. Your previous settings are still in place.",
        });
      return false;
    }
  },
  suppressNudgePopup(userId: string, id: string) {
    if (state.userId === userId && !state.openedNudges.includes(id))
      publish({ openedNudges: [...state.openedNudges.slice(-99), id] });
  },
  setDeviceError(deviceError: string) {
    if (state.deviceError !== deviceError) publish({ deviceError });
  },
  setPermission(permission: NotificationPermission) {
    if (state.permission !== permission) publish({ permission });
  },
};
