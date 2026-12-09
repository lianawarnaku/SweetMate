import { useAppleCalendar } from "@/hooks/useAppleCalendar";
import { googleCalendarConnectionState } from "@/lib/googleCalendarConnectionState";
import { usePrivatePersonalTasks } from "@/hooks/usePrivatePersonalTasks";
import { saveFeedback, saveRequest } from "@/lib/saveFeedback";
import { fetchAllRows } from "@/lib/pagination";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { supabase, pendingOperations } from "@/lib/supabase";
import type { PersonalScheduleItem, SchedulePreferences, ScheduleSources, TaskScheduleUpdate } from "@/lib/personalSchedule";

import { ScheduleCompletionQueue } from "@/lib/scheduleCompletionQueue";

const EMPTY: PersonalScheduleItem[] = [];
export async function googleScheduleRequest(path: string, body?: unknown) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in to sync your Google schedule.");
  const response = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/google-schedule/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok) throw new Error(value?.error ?? "Google schedule sync is unavailable. Try again shortly.");
  return value;
}
export function usePersonalSchedule(userId: string | null, householdId: string | null) {
  const nativeTasks=usePrivatePersonalTasks(userId);
  const appleCalendar = useAppleCalendar(userId, householdId);
  const subscribeConnection = useCallback((listener: () => void) => googleCalendarConnectionState.subscribe(userId, listener), [userId]);
  const readConnection = useCallback(() => googleCalendarConnectionState.getSnapshot(userId), [userId]);
  const connection = useSyncExternalStore(subscribeConnection, readConnection, readConnection);
  const disconnected = connection.connected === false;
  const [state, setState] = useState<{ userId: string; householdId: string | null; prefs: SchedulePreferences | null; items: PersonalScheduleItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const scope = `${userId}:${householdId}`;
  useEffect(() => { setLoading(false); setError(null); }, [scope]);
  const current = useRef(scope); current.current = scope;
  const syncPending = useRef<string | null>(null);
  const version = useRef(0);
  const stateRef = useRef(state); stateRef.current = state;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const completions = useRef<{ scope: string; queue: ScheduleCompletionQueue } | null>(null);
  if (!completions.current || completions.current.scope !== scope) {
    completions.current?.queue.dispose();
    completions.current = { scope, queue: new ScheduleCompletionQueue({
      prepare: pendingOperations ? async (id, completed) => {
        const staged = await pendingOperations.prepareRpc("update_personal_schedule_task", { task_id: id, completed }, scope);
        return { send: async () => { const result = await staged.send(); if (result.status >= 300) throw result.data; } };
      } : undefined,
      save: async (id, completed) => {
        const { error } = await saveRequest(signal => supabase.rpc("update_personal_schedule_task", { task_id: id, completed }).abortSignal(signal));
        if (error) throw error;
      },
      change: (id, completedAt) => {
        if (!mounted.current || current.current !== scope) return;
        ++version.current;
        setState(previous => previous?.userId === userId && previous.householdId === householdId
          ? { ...previous, items: previous.items.map(item => item.id === id ? { ...item, app_completed_at: completedAt } : item) }
          : previous);
      },
      settled: () => { if (current.current === scope) ++version.current; },
    }) };
  }
  useEffect(() => {
    if (!disconnected) return;
    ++version.current;
    setState(previous => previous?.userId === userId ? { ...previous, prefs: null, items: [] } : previous);
    setError(null);
    setLoading(false);
  }, [disconnected, userId]);
  const refresh = useCallback(async () => {
    if (!userId || !householdId || current.current !== scope) return;
    const connectionAtStart = googleCalendarConnectionState.getSnapshot(userId);
    if (connectionAtStart.connected === false) return;
    const request = ++version.current;
    const [householdPrefs, syncPrefs, items] = await Promise.all([
      supabase.from("member_schedule_preferences").select("user_id,household_id,enabled,calendar_ids,task_list_ids,timezone").eq("user_id", userId).eq("household_id", householdId).maybeSingle(),
      supabase.from("personal_schedule_preferences").select("synced_at,sync_error").eq("user_id", userId).maybeSingle(),
      fetchAllRows(() => supabase.from("personal_schedule_items").select("*").eq("user_id", userId), undefined, { isCurrent: () => current.current === scope && request === version.current }),
    ]);
    if (current.current !== scope || request !== version.current ||
      googleCalendarConnectionState.getSnapshot(userId).revision !== connectionAtStart.revision) return;
    const failure = householdPrefs.error || syncPrefs.error || items.error;
    if (failure) throw failure;
    const config: SchedulePreferences | null = householdPrefs.data
      ? { ...householdPrefs.data, synced_at: syncPrefs.data?.synced_at ?? null, sync_error: syncPrefs.data?.sync_error ?? null }
      : null;
    setState({ userId, householdId, prefs: config,
      items: completions.current!.queue.overlay(((items.data ?? []) as PersonalScheduleItem[]).filter((item) => item.user_id === userId && config?.enabled &&
        (item.source === "google-event" ? config.calendar_ids : config.task_list_ids).includes(item.resource_id))) });
  }, [userId, householdId, scope]);
  const sync = useCallback(async (day?: string) => {
    if (!userId || !householdId || current.current !== scope || syncPending.current === scope || googleCalendarConnectionState.getSnapshot(userId).connected === false) return;
    syncPending.current = scope; setLoading(true); setError(null);
    try { await googleScheduleRequest("sync", day ? { day } : {}); if (current.current === scope) await refresh(); }
    catch (failure) { if (current.current === scope) setError(failure && typeof failure === "object" && "message" in failure ? String(failure.message) : "Your schedule could not sync."); throw failure; }
    finally { if (syncPending.current === scope) syncPending.current = null; if (current.current === scope) setLoading(false); }
  }, [userId, householdId, scope, refresh]);
  const inScope = state?.userId === userId && state.householdId === householdId;
  const enabled = !disconnected && inScope && state?.prefs?.enabled === true;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const reload = () => { if (active) void refresh().catch((failure) => { if (active) setError(failure.message ?? "Your schedule could not load."); }); };
    reload();
    const stopRecovery = pendingOperations?.subscribeRecovery(reload);
    const onFocus = () => { reload(); if (enabled) void sync().catch(() => {}); };
    const listener = AppState.addEventListener("change", (value) => { if (value === "active") onFocus(); });
    if (Platform.OS === "web" && typeof window !== "undefined") window.addEventListener("focus", onFocus);
    const poll = setInterval(onFocus, 60_000);
    return () => { active = false; stopRecovery?.(); clearInterval(poll); listener.remove(); if (Platform.OS === "web" && typeof window !== "undefined") window.removeEventListener("focus", onFocus); };
  }, [userId, enabled, connection.connected, refresh, sync]);
  useEffect(() => { if (enabled) void sync().catch(() => {}); }, [enabled, sync]);
  const configure = useCallback(async (calendars: string[], tasks: string[], timezone: string, enable: boolean) => {
    if (!householdId || current.current !== scope) throw Object.assign(new Error("Reopen Google schedule settings in the current household."), { name: "AbortError" });
    const { error } = await supabase.rpc("configure_household_schedule", { target_household_id: householdId, calendar_ids: calendars, task_list_ids: tasks, schedule_timezone: timezone, enable_sync: enable });
    if (error) throw error;
    await refresh();
    if (enable) await sync();
  }, [householdId, scope, refresh, sync]);
  const updateTask = useCallback(async (id: string, update: TaskScheduleUpdate): Promise<void> => {
    if (current.current !== scope) throw Object.assign(new Error("The schedule account changed."), { name: "AbortError" });
    if (id.startsWith("apple:")) { if(typeof update.completed!=="boolean" || Object.keys(update).some(key=>key!=="completed")) throw new Error("Edit Apple events in Apple Calendar."); await saveFeedback.run(scope, `schedule:${id}`, "Apple Calendar", () => updateTask(id,update), () => appleCalendar.complete(id,update.completed!), "The Apple event checkmark could not be saved."); return; }
    if (id.startsWith("personal:")) { if(typeof update.completed!=="boolean")throw new Error("Edit this personal task using its time picker.");await nativeTasks.complete(id,update.completed);return; }
    if (typeof update.completed === "boolean" && Object.keys(update).every(key => key === "completed")) {
      const snapshot = stateRef.current;
      const item = snapshot?.userId === userId && snapshot.householdId === householdId ? snapshot.items.find(item => item.id === id) : null;
      if (!item) throw new Error("This schedule item is unavailable. Refresh and try again.");
      await saveFeedback.run(scope, `schedule:${id}`, "Google schedule", () => updateTask(id, update),
        () => completions.current!.queue.update(item, update.completed!),
        "Google schedule save not confirmed. The previous checkmark was restored.");
      return;
    }
    const { error } = await supabase.rpc("update_personal_schedule_task", { task_id: id, completed: update.completed ?? null,
      task_period: update.period ?? null, time_start: update.start ?? null, time_end: update.end ?? null, clear_time: update.clearTime ?? false });
    if (error) throw error;
    await refresh();
  }, [refresh, userId, householdId, scope, nativeTasks.complete, appleCalendar.complete]);
  const sources = useCallback(async (): Promise<ScheduleSources> => googleScheduleRequest("sources"), []);
  const syncAll = useCallback(async (day?: string) => { await Promise.all([sync(day), appleCalendar.refresh(day)]); }, [sync, appleCalendar.refresh]);
  return { userId, saveScope: scope, items: [...(!disconnected && inScope ? state!.items : EMPTY),...nativeTasks.items,...appleCalendar.items], appleCalendar, personalTasks: nativeTasks, prefs: !disconnected && inScope ? state!.prefs : null,
    configured: !disconnected && inScope && state!.prefs !== null,
    loading: !disconnected && loading, error: disconnected ? null : error, ready: inScope || Boolean(disconnected && userId && householdId), refresh, sync: syncAll, sources, configure, updateTask };
}
