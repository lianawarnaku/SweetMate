import { scheduleItemsForView, scheduleCompletionBoundary, scheduleArchiveBoundary, type ScheduleView } from "@/lib/scheduleLifecycle";
import { TimeWheelField } from "@/components/TimeWheelField";
import { useModalDismissal } from "@/hooks/useModalDismissal";
import { compareScheduleItems } from "@/lib/privatePersonalTasks";
import { saveFeedback } from "@/lib/saveFeedback";
import { SaveFeedbackNotice } from "@/components/SaveFeedbackNotice";
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, AppState, KeyboardAvoidingView, Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/components/GlassButton";
import { GlassModalBackdrop, GlassModalSurface } from "@/components/GlassModalSurface";
import { MyDayRow, myDayRowStyles } from "@/components/MyDayRow";
import { CompletionMotion, CompletionText } from "@/components/CompletionMotion";
import { useCompletionFeedback } from "@/hooks/useCompletionFeedback";
import { success as hapticSuccess, error as hapticError, tapLight } from "@/lib/haptics";
import { GlassCheckCircle, type CheckboxConfettiHandle } from "@/components/GlassCheckCircle";
import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { KEYBOARD_BEHAVIOR } from "@/lib/keyboard";
import { householdDueDate } from "@/lib/choreTimezone";
import { scheduleDateKey, scheduleDateLabel, scheduleItemCompletionProgress, scheduleItemPeriod, scheduleItemProgress, scheduleItemTimes, scheduleItemsForDay, scheduleTimeLabel, type PersonalScheduleItem, type TaskScheduleUpdate } from "@/lib/personalSchedule";
import type { Chore } from "@/context/AppContext";

const SCHEDULE_CHECK_SIZE = 24;
const SCHEDULE_CHECK_STROKE = 1.7;

function ScheduleCheck({ item, now, pending, disabled, onPress, style }: {
  item: PersonalScheduleItem; now: number; pending: boolean; disabled: boolean;
  onPress: () => void; style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();
  const burstRef = useRef<CheckboxConfettiHandle>(null);
  const progress = scheduleItemCompletionProgress(item, now);
  const timed = Boolean(scheduleItemTimes(item).start && scheduleItemTimes(item).end);
  const center = SCHEDULE_CHECK_SIZE / 2;
  const radius = (SCHEDULE_CHECK_SIZE - SCHEDULE_CHECK_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  return <TouchableOpacity accessibilityRole="checkbox"
    accessibilityLabel={`${item.app_completed_at ? "Mark incomplete" : "Complete"} in SweetMate: ${item.title}`}
    accessibilityHint={item.app_completed_at ? "Completed in SweetMate." : timed ? `Time block ${Math.round(progress * 100)} percent elapsed. Completion is tracked in SweetMate.` : "Completion is tracked in SweetMate."}
    aria-checked={Boolean(item.app_completed_at)} aria-busy={pending} accessibilityState={{ checked: Boolean(item.app_completed_at), busy: pending, disabled }}
    disabled={disabled} onPress={() => { if (!item.app_completed_at) burstRef.current?.celebrate(); onPress(); }} activeOpacity={0.75} hitSlop={4} style={[styles.check, style]}>
    <View pointerEvents="none" style={styles.ring}>
      <GlassCheckCircle burstRef={burstRef} size={SCHEDULE_CHECK_SIZE} state={item.app_completed_at ? "checked" : "idle"} />
      <Svg width={SCHEDULE_CHECK_SIZE} height={SCHEDULE_CHECK_SIZE} style={StyleSheet.absoluteFill}>
        {progress > 0 && <Circle cx={center} cy={center} r={radius} fill="none" stroke={colors.primary} strokeWidth={SCHEDULE_CHECK_STROKE} strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress)} rotation={-90} origin={`${center},${center}`} />}
      </Svg>
    </View>
  </TouchableOpacity>;
}

export function PersonalAgenda({ items, chores, day, timezone, renderChore, onUpdateItem, saveScope = "", hasCompletedChores = false, onEditPersonal, view = "day" }: {
  view?: ScheduleView;
  onEditPersonal?: (id:string)=>void;
  items: PersonalScheduleItem[]; chores: Chore[]; day: string; timezone: string; saveScope?: string; hasCompletedChores?: boolean;
  renderChore: (chore: Chore) => React.ReactNode; onUpdateItem: (id: string, update: TaskScheduleUpdate) => Promise<void>;
}) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAccessibilityPreferences();
  const [now, setNow] = useState(Date.now);
  const [showCompleted, setShowCompleted] = useState(false);
  useEffect(() => setShowCompleted(false), [day, timezone, saveScope, view]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedItem = items.find(item => item.id === selectedId) ?? null;
  const isTask = selectedItem?.source === "google-task";
  const [period, setPeriod] = useState<"morning" | "night">("morning");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const hasTimeBlock = Boolean(start || end);
  const effectivePeriod = /^([01]\d|2[0-3]):[0-5]\d$/.test(start)
    ? Number(start.slice(0, 2)) < 18 ? "morning" : "night"
    : period;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(() => new Set());
  const saveSnapshot = useSyncExternalStore(saveFeedback.subscribe, saveFeedback.getSnapshot, saveFeedback.getSnapshot);
  const retryPendingIds = new Set(saveSnapshot.scope === saveScope ? saveSnapshot.issues.filter(issue => issue.phase === "pending" && issue.key.startsWith("schedule:")).map(issue => issue.key.slice("schedule:".length)) : []);
  const working = useRef(false);
  const pendingIntents = useRef(new Map<string, { completed: boolean; token: number }>());
  const nextIntent = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const viewScope = `${day}:${timezone}:${view}`;
  const currentView = useRef(viewScope); currentView.current = viewScope;
  const selectedPending = selectedId !== null && (updatingIds.has(selectedId) || retryPendingIds.has(selectedId));
  const feedback = useCompletionFeedback(`personal-agenda:${day}:${timezone}`);
  const selectedItems = scheduleItemsForView(items, day, timezone, new Date(now), view);
  const dayItems = items.filter(item => selectedItems.some(selected => selected.id === item.id) || feedback.completingIds.has(item.id));
  const visible = dayItems.filter((item) => !item.app_completed_at || feedback.completingIds.has(item.id) || (view === "done" || showCompleted));
  const allDone = chores.length === 0 && visible.length === 0 && (hasCompletedChores || dayItems.some(item => Boolean(item.app_completed_at)));
  const active = visible.some((item) => scheduleItemProgress(item, now));
  useEffect(() => {
    const update = () => setNow(Date.now());
    const interval = setInterval(update, active ? 1000 : 15000);
    const boundaries = visible.flatMap((item) => { const time = scheduleItemTimes(item); return [time.start, time.end].flatMap((stamp) => stamp && Date.parse(stamp) > Date.now() ? [Date.parse(stamp)] : []); });
    boundaries.push(...items.flatMap(item => [scheduleCompletionBoundary(item), scheduleArchiveBoundary(item, timezone)]).filter((value): value is Date => Boolean(value && +value > Date.now())).map(Number));
    const next = boundaries.length ? setTimeout(update, Math.min(2_147_483_647, Math.max(10, Math.min(...boundaries) - Date.now() + 10))) : null;
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") update(); });
    return () => { clearInterval(interval); if (next) clearTimeout(next); listener.remove(); };
  }, [active, items, day, timezone, view]);
  const update = async (item: PersonalScheduleItem, value: TaskScheduleUpdate) => {
    if (working.current || typeof value.completed !== "boolean") return;
    const previous = pendingIntents.current.get(item.id);
    if (previous ? previous.completed === value.completed : Boolean(item.app_completed_at) === value.completed) return;
    const token = ++nextIntent.current;
    const operationScope = viewScope;
    pendingIntents.current.set(item.id, { completed: value.completed, token });
    setUpdatingIds(new Set(pendingIntents.current.keys()));
    setError(null);
    // Feedback follows the tap immediately; persistence runs in the background.
    if (value.completed) { feedback.holdCompletion(item.id); hapticSuccess(); }
    else { feedback.cancelCompletion(item.id); tapLight(); }
    try { await onUpdateItem(item.id, value); }
    catch (failure) {
      if (mounted.current && currentView.current === operationScope && pendingIntents.current.get(item.id)?.token === token &&
          !(failure && typeof failure === "object" && "name" in failure && failure.name === "AbortError")) {
        feedback.cancelCompletion(item.id);
        hapticError();
        if (!saveScope) setError(failure && typeof failure === "object" && "message" in failure ? String(failure.message) : "This item could not be saved. Please try again.");
      }
    }
    finally {
      if (pendingIntents.current.get(item.id)?.token === token) {
        pendingIntents.current.delete(item.id);
        if (mounted.current) setUpdatingIds(new Set(pendingIntents.current.keys()));
      }
    }
  };
  const open = (item: PersonalScheduleItem) => {
    setSelectedId(item.id); setPeriod(scheduleItemPeriod(item, timezone, day)); setError(null);
    const clock = (stamp: string | null) => stamp ? new Date(stamp).toLocaleTimeString("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";
    setStart(clock(item.override_start)); setEnd(clock(item.override_end));
  };
  const close = () => { if (!working.current) { setSelectedId(null); setError(null); } };
  const modalDismissal=useModalDismissal(selectedItem!==null,close);
  const save = async () => {
    if (!selectedItem || !isTask || working.current || selectedPending) return;
    const valid = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    if ((start || end) && (!valid(start) || !valid(end) || end <= start)) { setError("Choose both a start and end time, with the end after the start."); return; }
    const originalStart = selectedItem.override_start ?? selectedItem.starts_at;
    const taskDay = view === "archived" || view === "done" ? originalStart ? scheduleDateKey(new Date(originalStart), timezone) : selectedItem.starts_on ?? day : day;
    const stamp = (value: string) => householdDueDate(taskDay, Number(value.slice(0, 2)), timezone, Number(value.slice(3, 5)));
    working.current = true; setSaving(true); setError(null);
    try { await onUpdateItem(selectedItem.id, { period: effectivePeriod, ...(start && end ? { start: stamp(start), end: stamp(end) } : { clearTime: true }) }); setSelectedId(null); }
    catch (failure) { setError(failure && typeof failure === "object" && "message" in failure ? String(failure.message) : "This task could not be scheduled."); }
    finally { working.current = false; setSaving(false); }
  };
  return <View>
    {(view === "archived" || view === "done") && !dayItems.length && !chores.length && <Text style={[styles.meta, { color: colors.mutedForeground }]}>{view === "archived" ? "No archived items. Items move here seven days after their due time." : "No items completed in the last 24 hours."}</Text>}
    {!allDone && ((view !== "archived" && view !== "done") || dayItems.length > 0 || chores.length > 0) && (["anytime", "morning", "night"] as const).map((part) => {
      const dayChores = part === "anytime" ? [] : chores.filter((chore) => (chore.timeOfDay === "night" ? "night" : "morning") === part);
      const personal = visible.filter((item) => (item.source === "personal-task" && !scheduleItemTimes(item).start ? "anytime" : scheduleItemPeriod(item, timezone, day)) === part).sort((a, b) => {
        // Finish the jiggle before moving the newly checked row.
        const aDone = Boolean(a.app_completed_at) && !feedback.completingIds.has(a.id);
        const bDone = Boolean(b.app_completed_at) && !feedback.completingIds.has(b.id);
        if (aDone !== bDone) return aDone ? 1 : -1;
        return compareScheduleItems(a,b);
      });
      if(part === "anytime" && !personal.length)return null;
      return <View key={part} style={styles.period}>
        <View style={styles.periodTitle}><Feather name={part === "anytime" ? "clock" : part === "morning" ? "sunrise" : "moon"} size={17} color={colors.mutedForeground} /><Text accessibilityRole="header" style={[styles.heading, { color: colors.foreground }]}>{part === "anytime" ? "Any time" : part === "morning" ? "Day" : "Night"}</Text></View>
        {dayChores.map((chore) => <React.Fragment key={chore.id}>{renderChore(chore)}</React.Fragment>)}
        {personal.map((item) => {
          const progress = scheduleItemProgress(item, now);
          const remaining = progress ? Math.ceil(progress.remainingMs / 60000) : 0;
          const timeLabel = `${view === "archived" || view === "done" ? `${scheduleDateLabel(item, timezone)} · ` : ""}${scheduleTimeLabel(item, timezone)}`;
          const liveLabel = progress ? `Happening now · ${remaining >= 60 ? `${Math.ceil(remaining / 60)}h` : `${remaining}m`} left` : null;
          return <MyDayRow motionKey={`schedule:${saveScope}:${item.id}`} key={item.id} completed={Boolean(item.app_completed_at)} departing={feedback.completingIds.has(item.id)}>
            <ScheduleCheck item={item} now={now} pending={updatingIds.has(item.id) || retryPendingIds.has(item.id)} disabled={saving}
              onPress={() => void update(item, { completed: !item.app_completed_at })} />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`View details: ${item.title}`}
              accessibilityHint={`${timeLabel}${item.source === "personal-task" ? " · Personal" : ""}${liveLabel ? `. ${liveLabel}` : ""}. Opens item details in SweetMate`}
              disabled={saving} activeOpacity={0.75} style={styles.eventButton} onPress={() => open(item)}>
              <View style={myDayRowStyles.copy}>
                <CompletionText completed={Boolean(item.app_completed_at)} numberOfLines={1}
                  style={[myDayRowStyles.title, { color: item.app_completed_at ? colors.mutedForeground : colors.foreground }]}>{item.title}</CompletionText>
                <View style={myDayRowStyles.meta}>
                  <Text numberOfLines={1} style={[myDayRowStyles.metadataText, { color: colors.mutedForeground }]}>{timeLabel}{item.source === "personal-task" ? " · Personal" : ""}{liveLabel ? ` · ${liveLabel}` : ""}</Text>
                </View>
              </View>
              <View style={myDayRowStyles.trailing}><Feather name="chevron-right" size={16} color={colors.mutedForeground} /></View>
            </TouchableOpacity>
          </MyDayRow>;
        })}
        {!dayChores.length && !personal.length && <Text style={[styles.empty, { color: colors.mutedForeground }]}>Nothing planned</Text>}
      </View>;
    })}
    {view !== "done" && view !== "archived" && dayItems.some(item => item.app_completed_at) && <TouchableOpacity
      accessibilityRole="button" accessibilityLabel={showCompleted ? "Hide completed items" : "View completed items"}
      onPress={() => setShowCompleted(value => !value)} style={{ paddingVertical: 14, alignItems: "center" }}>
      <Text style={[styles.meta, { color: colors.mutedForeground }]}>{showCompleted ? "Hide completed items" : "View completed items"}</Text>
    </TouchableOpacity>}
    {error && !selectedItem && <Text accessibilityRole="alert" style={[styles.message, { color: colors.destructive }]}>{error}</Text>}
    <Modal visible={selectedItem !== null} transparent animationType={reduceMotion ? "none" : "fade"} onRequestClose={close} onDismiss={modalDismissal.onDismiss}>
      <KeyboardAvoidingView behavior={KEYBOARD_BEHAVIOR} style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <GlassModalBackdrop onPress={close} accessibilityLabel="Close item details" />
        <GlassModalSurface style={styles.sheet}>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>{selectedItem?.source === "personal-task" ? "Personal task · Only you" : isTask ? "Google Task" : selectedItem?.source === "apple-event" ? "Apple Calendar event · This device" : "Google Calendar event"}</Text>
          <Text accessibilityRole="header" style={[styles.modalTitle, { color: colors.foreground }]}>{selectedItem?.title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }}>
            {selectedItem && <>
              <Text style={[styles.meta, { color: colors.foreground }]}>{scheduleDateLabel(selectedItem, timezone)} · {scheduleTimeLabel(selectedItem, timezone)}</Text>
              <CompletionMotion motionKey={`schedule-detail:${saveScope}:${selectedItem.id}`} completed={Boolean(selectedItem.app_completed_at)} style={styles.row}>
                <ScheduleCheck item={selectedItem} now={now} pending={updatingIds.has(selectedItem.id) || retryPendingIds.has(selectedItem.id)} disabled={saving} onPress={() => void update(selectedItem, { completed: !selectedItem.app_completed_at })} />
                <Text style={[styles.meta, { color: colors.foreground }]}>{selectedItem.app_completed_at ? "Completed in SweetMate" : "Mark complete in SweetMate"}</Text>
              </CompletionMotion>
            </>}
            {isTask && <>
              <View accessibilityRole="radiogroup" style={styles.row}>
                {(["morning", "night"] as const).map((value) => <GlassButton key={value} tone={effectivePeriod === value ? "primary" : "neutral"} disabled={saving || selectedPending || hasTimeBlock} accessibilityRole="radio" aria-checked={effectivePeriod === value} accessibilityState={{ checked: effectivePeriod === value }} onPress={() => { if (!hasTimeBlock) setPeriod(value); }} style={{ flex: 1, borderRadius: 12 }}>
                  <Text style={[styles.title, { color: effectivePeriod === value ? colors.actionForeground : colors.foreground }]}>{value === "morning" ? "Day" : "Night"}</Text>
                </GlassButton>)}
              </View>
              {hasTimeBlock && <Text style={[styles.meta, { color: colors.mutedForeground }]}>Day or Night follows the start time. Clear both times to choose it manually.</Text>}
              <Text style={[styles.meta, { color: colors.mutedForeground }]}>Optional time block · 24-hour time</Text>
              <View style={styles.row}>
                <View style={styles.copy}><Text style={[styles.meta, { color: colors.mutedForeground }]}>Start</Text><TimeWheelField accessibilityLabel="Task start time" value={start} onChange={setStart} defaultTime="09:00" timezone={timezone} optional disabled={saving || selectedPending} /></View>
                <View style={styles.copy}><Text style={[styles.meta, { color: colors.mutedForeground }]}>End</Text><TimeWheelField accessibilityLabel="Task end time" value={end} onChange={setEnd} defaultTime="10:00" timezone={timezone} optional disabled={saving || selectedPending} /></View>
              </View>
              <Text style={[styles.meta, { color: colors.mutedForeground }]}>Task checkmarks and added times are saved in SweetMate.</Text>
            </>}
            {selectedItem?.source === "personal-task" && onEditPersonal && <GlassButton tone="neutral" onPress={()=>{const id=selectedItem.id;modalDismissal.dismiss(undefined,0,()=>onEditPersonal(id));}} accessibilityLabel="Edit personal task date and time"><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Edit personal task</Text></GlassButton>}
            {selectedItem?.link && <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${selectedItem.title} in Google`} style={styles.googleLink}
              onPress={() => void Linking.openURL(selectedItem.link!).catch(() => setError("This Google item could not open."))}>
              <Text style={[styles.meta, { color: colors.mutedForeground, textDecorationLine: "underline" }]}>Open in Google</Text>
            </TouchableOpacity>}
            {selectedId && saveScope && <SaveFeedbackNotice inline scope={saveScope} onlyKey={`schedule:${selectedId}`} />}
            {error && <Text accessibilityRole="alert" style={[styles.meta, { color: colors.destructive }]}>{error}</Text>}
          </ScrollView>
          <View style={styles.row}>
            <GlassButton tone="neutral" disabled={saving} onPress={close} style={styles.button}><Text style={[styles.title, { color: colors.foreground }]}>{isTask ? "Cancel" : "Done"}</Text></GlassButton>
            {isTask && <GlassButton disabled={saving || selectedPending} onPress={() => void save()} style={styles.button}>{saving ? <ActivityIndicator color={colors.actionForeground} /> : <Text style={[styles.title, { color: colors.actionForeground }]}>Save</Text>}</GlassButton>}
          </View>
        </GlassModalSurface>
      </KeyboardAvoidingView>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  period: { gap: 12, paddingBottom: 16 }, periodTitle: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8 }, heading: { fontFamily: "Inter_700Bold", fontSize: 17 },
  eventButton: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 }, row: { flexDirection: "row", alignItems: "center", gap: 10 }, copy: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 14 }, meta: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  check: myDayRowStyles.check, ring: { width: SCHEDULE_CHECK_SIZE, height: SCHEDULE_CHECK_SIZE, justifyContent: "center", alignItems: "center" },
  empty: { fontFamily: "Inter_400Regular", fontSize: 13, paddingBottom: 8 }, message: { marginHorizontal: 16, fontFamily: "Inter_400Regular", fontSize: 13 },
  overlay: { flex: 1, paddingHorizontal: 16, justifyContent: "center" }, sheet: { width: "100%", maxWidth: 520, maxHeight: "100%", alignSelf: "center", padding: 20, borderRadius: 24, gap: 18 }, modalTitle: { fontFamily: "Inter_700Bold", fontSize: 20 },
  input: { minHeight: 48, borderRadius: 12, paddingHorizontal: 12, fontFamily: "Inter_500Medium", fontSize: 16 }, button: { flex: 1, borderRadius: 12 }, googleLink: { minHeight: 44, justifyContent: "center" },
});
