import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useAppContextSelector } from "@/context/AppContext";
import { supabase } from "@/lib/supabase";
import { registerPushDevice, unregisterPushDevice, recordNotificationPermission } from "@/lib/pushRegistration";
import { NotificationPrompt } from "./NotificationControls";
import { notificationPreferences } from "@/lib/notificationPreferences";
import { checkNotificationPermission, onNotificationPermissionChange } from "@/lib/notificationDevice";
import { reportRuntimeError } from "@/lib/runtimeDiagnostics";

if (Platform.OS === "ios") Notifications.setNotificationHandler({ handleNotification: async () => ({
  // The existing NudgeToast is the foreground presentation.
  shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false,
}) });
export function PushNotificationManager({ userId, promptReady = true }: { userId: string | null; promptReady?: boolean }) {
  const { switchSweet, householdComplete } = useAppContextSelector(context => ({ switchSweet: context.switchSweet, householdComplete: context.householdComplete }));
  useEffect(() => { void notificationPreferences.setUser(userId).then(() => { if (Platform.OS !== "ios" || !Device.isDevice) notificationPreferences.setPermission("unavailable"); }); }, [userId]);
  useEffect(() => {
    if (!userId) return;
    // Android keeps realtime/in-app nudges only. Do not request notification
    // permission, initialize an FCM token, or register background push listeners.
    if (Platform.OS === "android") {
      void unregisterPushDevice().catch(error => reportRuntimeError("disable Android push registration", error));
      return;
    }
    if (!Device.isDevice) return;
    let active = true;
    let busy = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const register = async () => {
      if (busy || !active) return;
      busy = true;
      try {
        const permission = await checkNotificationPermission();
        if (!active || notificationPreferences.getSnapshot().userId !== userId) return;
        if (!notificationPreferences.getSnapshot().ready) return;
        await recordNotificationPermission(userId, notificationPreferences.getSnapshot().permission);
        if (!active) return;
        if (!permission || (!permission.granted && permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL) || !notificationPreferences.getSnapshot().ready || !notificationPreferences.getSnapshot().preferences.housemate_nudges || !(notificationPreferences.getSnapshot().preferences.chores || notificationPreferences.getSnapshot().preferences.expenses)) {
          await unregisterPushDevice(); return;
        }
        const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
        if (!projectId) throw new Error("Push project configuration is missing.");
        const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        if (active) { await registerPushDevice(userId, token, Platform.OS); notificationPreferences.setDeviceError(""); }
      } catch (error) {
        reportRuntimeError("register nudge notifications", error);
        if (active && notificationPreferences.getSnapshot().userId === userId) notificationPreferences.setDeviceError("Phone permission could not be checked or this device could not register for alerts. Retry when connected.");
        if (active) retry = setTimeout(() => { void register(); }, 60000);
      } finally { busy = false; }
    };
    let handled: string | undefined;
    const open = async (response: Notifications.NotificationResponse | null) => {
      if (!response || !active) return;
      const id = response.notification.request.identifier;
      const data = response.notification.request.content.data;
      if (id === handled || !data || data.type !== "nudge" || typeof data.nudgeId !== "string") return;
      // Confirm this signed-in user owns the alert; never route arbitrary payload URLs.
      const { data: nudge, error } = await supabase.from("nudges").select("id,to_member_id,household_id,expense_id")
        .eq("id", data.nudgeId).eq("to_member_id", userId).maybeSingle();
      if (error || !active || !nudge) return;
      handled = id;
      notificationPreferences.suppressNudgePopup(userId!, nudge.id);
      void Promise.resolve(supabase.rpc("acknowledge_received_nudge", { p_nudge_id: nudge.id })).then(({ error }) => { if (error) reportRuntimeError("acknowledge opened nudge", error); }).catch(error => reportRuntimeError("acknowledge opened nudge", error));
      switchSweet(nudge.household_id);
      router.push(nudge.expense_id ? { pathname: "/(tabs)/expenses", params: { expenseId: nudge.expense_id, householdId: nudge.household_id } } : { pathname: "/(tabs)/group", params: { nudgeId: nudge.id } });
      await Notifications.clearLastNotificationResponseAsync();
    };
    let lastPreferences = "";
    const unsubscribePreferences = notificationPreferences.subscribe(() => {
      const snapshot = notificationPreferences.getSnapshot();
      const key = JSON.stringify([snapshot.userId, snapshot.ready, snapshot.preferences.housemate_nudges, snapshot.preferences.chores, snapshot.preferences.expenses]);
      if (key !== lastPreferences) { lastPreferences = key; void register(); }
    });
    const unsubscribePermission = onNotificationPermissionChange(() => { void register(); });
    void register();
    void Notifications.getLastNotificationResponseAsync().then(open).catch(error => reportRuntimeError("open nudge notification", error));
    const tokenListener = Notifications.addPushTokenListener(() => { void register(); });
    const responseListener = Notifications.addNotificationResponseReceivedListener(response => { void open(response).catch(error => reportRuntimeError("open nudge notification", error)); });
    const appListener = AppState.addEventListener("change", state => { if (state === "active") { void notificationPreferences.refresh(); void register(); } });
    return () => { active = false; unsubscribePreferences(); unsubscribePermission(); clearTimeout(retry); tokenListener.remove(); responseListener.remove(); appListener.remove(); };
  }, [userId, switchSweet]);
  return <NotificationPrompt eligible={Boolean(userId && householdComplete && promptReady)} />;
}
