import { usePrivatePersonalTasks } from "@/hooks/usePrivatePersonalTasks";
import { saveFeedback, saveRequest } from "@/lib/saveFeedback";
import { fetchAllRows } from "@/lib/pagination";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { supabase, pendingOperations } from "@/lib/supabase";
import type { BusyActivity, PersonalScheduleItem, SchedulePreferences, ScheduleSources, TaskScheduleUpdate } from "@/lib/personalSchedule";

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
export function usePersonalSchedule(userId: string | null, householdId: string | null, showActivity: boolean) {
  const nativeTasks=usePrivatePersonalTasks(userId);
  const [state, setState] = useState<{ userId: string; householdId: string | null; prefs: SchedulePreferences | null; items: PersonalScheduleItem[]; shareBusy: boolean } | null>(null);
  const [busyState, setBusyState] = useState<{ userId: string; householdId: string; rows: BusyActivity[] } | null>(null);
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
  const refresh = useCallback(async () => {
    if (!userId || !householdId || current.current !== scope) return;
    const request = ++version.current;
    const [householdPrefs, syncPrefs, items, sharing] = await Promise.all([
      supabase.from("member_schedule_preferences").select("user_id,household_id,enabled,calendar_ids,task_list_ids,timezone").eq("user_id", userId).eq("household_id", householdId).maybeSingle(),
      supabase.from("personal_schedule_preferences").select("synced_at,sync_error").eq("user_id", userId).maybeSingle(),
      fetchAllRows(() => supabase.from("personal_schedule_items").select("*").eq("user_id", userId), undefined, { isCurrent: () => current.current === scope && request === version.current }),
      householdId ? supabase.from("member_schedule_sharing").select("enabled").eq("user_id", userId).eq("household_id", householdId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    if (current.current !== scope || request !== version.current) return;
    const failure = householdPrefs.error || syncPrefs.error || items.error || sharing.error;
    if (failure) throw failure;
    const config: SchedulePreferences | null = householdPrefs.data
      ? { ...householdPrefs.data, synced_at: syncPrefs.data?.synced_at ?? null, sync_error: syncPrefs.data?.sync_error ?? null }
      : null;
    setState({ userId, householdId, prefs: config, shareBusy: sharing.data?.enabled === true,
      items: completions.current!.queue.overlay(((items.data ?? []) as PersonalScheduleItem[]).filter((item) => item.user_id === userId && config?.enabled &&
        (item.source === "google-event" ? config.calendar_ids : config.task_list_ids).includes(item.resource_id))) });
  }, [userId, householdId, scope]);
  const sync = useCallback(async (day?: string) => {
    if (!userId || !householdId || current.current !== scope || syncPending.current === scope) return;
    syncPending.current = scope; setLoading(true); setError(null);
    try { await googleScheduleRequest("sync", day ? { day } : {}); if (current.current === scope) await refresh(); }
    catch (failure) { if (current.current === scope) setError(failure && typeof failure === "object" && "message" in failure ? String(failure.message) : "Your schedule could not sync."); throw failure; }
    finally { if (syncPending.current === scope) syncPending.current = null; if (current.current === scope) setLoading(false); }
  }, [userId, householdId, scope, refresh]);
  const inScope = state?.userId === userId && state.householdId === householdId;
  const enabled = inScope && state?.prefs?.enabled === true;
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
  }, [userId, enabled, refresh, sync]);
  useEffect(() => { if (enabled) void sync().catch(() => {}); }, [enabled, sync]);
  useEffect(() => {
    if (!userId || !householdId || !showActivity) return;
    let active = true;
    const reload = async () => {
      const { data, error } = await fetchAllRows<BusyActivity>(() => supabase.rpc("get_household_schedule_activity", { target_household_id: householdId }), [{ column: "member_id" }], { isCurrent: () => active && current.current === scope });
      if (active && !error) setBusyState({ userId, householdId, rows: data ?? [] });
    };
    void reload();
    const interval = setInterval(() => { void reload(); }, 20_000);
    const listener = AppState.addEventListener("change", (value) => { if (value === "active") void reload(); });
    return () => { active = false; clearInterval(interval); listener.remove(); };
  }, [householdId, userId, showActivity]);
  const configure = useCallback(async (calendars: string[], tasks: string[], timezone: string, enable: boolean) => {
    if (!householdId || current.current !== scope) throw Object.assign(new Error("Reopen Google schedule settings in the current household."), { name: "AbortError" });
    const { error } = await supabase.rpc("configure_household_schedule", { target_household_id: householdId, calendar_ids: calendars, task_list_ids: tasks, schedule_timezone: timezone, enable_sync: enable });
    if (error) throw error;
    await refresh();
    if (enable) await sync();
  }, [householdId, scope, refresh, sync]);
  const shareBusy = useCallback(async (enabled: boolean) => {
    if (!householdId || current.current !== scope) throw Object.assign(new Error("Select the current household to share busy status."), { name: "AbortError" });
    const { error } = await supabase.rpc("set_schedule_busy_sharing", { target_household_id: householdId, share_busy: enabled });
    if (error) throw error;
    await refresh();
  }, [householdId, scope, refresh]);
  const updateTask = useCallback(async (id: string, update: TaskScheduleUpdate): Promise<void> => {
    if (current.current !== scope) throw Object.assign(new Error("The schedule account changed."), { name: "AbortError" });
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
  }, [refresh, userId, householdId, scope, nativeTasks.complete]);
  const sources = useCallback(async (): Promise<ScheduleSources> => googleScheduleRequest("sources"), []);
  return { userId, saveScope: scope, items: [...(inScope ? state!.items : EMPTY),...nativeTasks.items], personalTasks: nativeTasks, prefs: inScope ? state!.prefs : null,
    configured: inScope && state!.prefs !== null,
    sharing: state?.userId === userId && state.householdId === householdId ? state.shareBusy : false,
    activity: showActivity && busyState?.householdId === householdId && busyState?.userId === userId ? busyState.rows : [],
    loading, error, ready: inScope, refresh, sync, sources, configure, shareBusy, updateTask };
}
