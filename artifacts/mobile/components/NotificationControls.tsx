import { OperationalNotice } from "@/components/OperationalNotice";
import { OutstandingReminderPreferences } from "./OutstandingReminderPreferences";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  AppState,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text as BaseText,
  type TextProps,
  View,
} from "react-native";
import { useTheme } from "@/constants/colors";
import { Surface } from "./Surface";
import { AppSwitch } from "./AppSwitch";
import { GlassButton } from "./GlassButton";
import { GlassModalSurface, GlassModalBackdrop } from "./GlassModalSurface";
import {
  notificationPreferences,
  useNotificationPreferences,
} from "@/lib/notificationPreferences";
import {
  enableNotifications,
  openNotificationSettings,
  refreshNotificationRegistration,
} from "@/lib/notificationDevice";
import { supabase } from "@/lib/supabase";

function Text({ style, ...props }: TextProps) {
  return (
    <BaseText {...props} style={[{ fontFamily: "Inter_400Regular" }, style]} />
  );
}

export function NotificationPrompt({ eligible }: { eligible: boolean }) {
  const state = useNotificationPreferences(),
    colors = useTheme();
  const [dismissed, setDismissed] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setDismissed(true);
    setError("");
    if (state.userId)
      void AsyncStorage.getItem(
        `sweetmate.notification-prompt.v1:${state.userId}`,
      )
        .then((value) => {
          if (active) setDismissed(value === "seen");
        })
        .catch(() => {
          if (active) setDismissed(false);
        });
    return () => {
      active = false;
    };
  }, [state.userId]);
  if (Platform.OS !== "ios") return null;
  const visible =
    eligible &&
    state.ready &&
    state.preferences.housemate_nudges &&
    (state.preferences.chores || state.preferences.expenses) &&
    state.permission === "not_requested" &&
    !state.preferences.prompt_seen &&
    !dismissed;
  const later = () => {
    setDismissed(true);
    if (state.userId)
      void AsyncStorage.setItem(
        `sweetmate.notification-prompt.v1:${state.userId}`,
        "seen",
      ).catch(() => {});
    void notificationPreferences.save({ prompt_seen: true });
  };
  return (
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={later}
    >
      <View style={{ flex: 1 }}>
        <GlassModalBackdrop onPress={later} accessibilityLabel="Not now" />
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <GlassModalSurface style={{ padding: 24, gap: 16 }}>
            <Text
              accessibilityRole="header"
              style={{
                color: colors.foreground,
                fontFamily: "Inter_600SemiBold",
                fontSize: 22,
              }}
            >
              Get notified when a housemate nudges you
            </Text>
            <Text
              style={{
                color: colors.mutedForeground,
                fontFamily: "Inter_400Regular",
                fontSize: 15,
              }}
            >
              Get a phone alert when a Sweetmate nudges you. No automatic
              reminders. Your household sees your last checked alert status. You
              can change this anytime in Settings.
            </Text>
            <OperationalNotice noticeKey="notification-settings-action" label="Notification settings" message={error} pending={state.busy || !state.ready} retry={() => notificationPreferences.refresh()} />
            <GlassButton
              disabled={state.busy}
              onPress={() => {
                void enableNotifications().catch(() =>
                  setError(
                    "Could not open notification permissions. Try again in Settings.",
                  ),
                );
              }}
            >
              <Text style={{ fontFamily: "Inter_400Regular", color: colors.primaryForeground }}>
                Enable notifications
              </Text>
            </GlassButton>
            <GlassButton tone="neutral" onPress={later}>
              <Text style={{ fontFamily: "Inter_400Regular", color: colors.foreground }}>Not now</Text>
            </GlassButton>
          </GlassModalSurface>
        </ScrollView>
      </View>
    </Modal>
  );
}
export function NotificationPreferencesPanel({ defaultOpen = false, embedded = false }: { defaultOpen?: boolean; embedded?: boolean } = {}) {
  const state = useNotificationPreferences(), p = state.preferences, colors = useTheme();
  const [expanded, setExpanded] = useState(defaultOpen), [error, setError] = useState("");
  useEffect(() => { setExpanded(defaultOpen);setError(""); }, [defaultOpen, state.userId]);
  const disabled = !state.ready || state.busy;
  const enabled = p.housemate_nudges && (p.chores || p.expenses);
  const Panel = embedded ? View : Surface;
  const Toggle = embedded ? AppSwitch : Switch;
  const toggle = async (value: boolean) => {
    setError("");
    try {
      if (value && state.permission === "not_requested") await enableNotifications();
      else await notificationPreferences.save(value ? { housemate_nudges: true, chores: true, expenses: true, quiet_enabled: false } : { housemate_nudges: false });
    } catch { setError("Could not update notifications. Please try again."); }
  };
  return <Panel style={embedded ? {} : {marginHorizontal:16,marginTop:20,borderColor:colors.border,borderWidth:1,borderRadius:20}}>
    {!embedded && <Pressable accessibilityRole="button" accessibilityLabel="Notifications" accessibilityState={{expanded}} aria-expanded={expanded}
      onPress={()=>setExpanded(value=>!value)} style={{minHeight:72,paddingHorizontal:16,paddingVertical:12,flexDirection:"row",alignItems:"center",gap:12}}>
      <View style={{width:36,height:36,borderRadius:12,backgroundColor:colors.primary+"18",alignItems:"center",justifyContent:"center"}}><Feather accessible={false} name="bell" size={18} color={colors.primary}/></View>
      <Text style={{flex:1,color:colors.foreground,fontFamily:"Inter_600SemiBold",fontSize:15}}>Notifications</Text>
      <Feather accessible={false} name={expanded?"chevron-down":"chevron-right"} size={19} color={colors.mutedForeground}/>
    </Pressable>}
    {(embedded || expanded) && <View style={{gap:12,paddingHorizontal:embedded ? 0 : 16,paddingBottom:embedded ? 0 : 16}}>
      <Text style={{ fontFamily: "Inter_400Regular",color:colors.mutedForeground,fontSize:15}}>Get a phone alert when a housemate nudges you about a chore or shared expense.</Text>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12,minHeight:48}}>
        <Text style={{color:colors.foreground,fontFamily:"Inter_500Medium",fontSize:16,flex:1}}>Allow nudge notifications</Text>
        <Toggle accessibilityLabel="Allow nudge notifications" disabled={disabled} value={enabled}
          onValueChange={value=>void toggle(value)} trackColor={{true:colors.primary,false:colors.border}}/>
      </View>
      <OutstandingReminderPreferences/>
      <Text accessibilityLiveRegion="polite" style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Phone alerts: {{enabled:"Enabled",disabled:"Off in phone settings",quiet:"Silent alerts in phone settings",not_requested:"Not enabled yet",checking:"Checking…",unavailable:"Available on iPhone; in-app nudges remain available here"}[state.permission]}</Text>
      {Platform.OS === "ios" && state.permission !== "enabled" && state.permission !== "unavailable" && <GlassButton disabled={disabled}
        onPress={()=>{void (state.permission === "not_requested" ? enableNotifications() : openNotificationSettings()).catch(()=>setError("Could not open phone settings."));}}>
        <Text style={{ fontFamily: "Inter_400Regular",color:colors.primaryForeground}}>{state.permission === "not_requested" ? "Enable notifications" : "Open phone settings"}</Text>
      </GlassButton>}
      <Text style={{ fontFamily: "Inter_400Regular",color:colors.mutedForeground}}>Nudges stay in your in-app inbox. Your household sees your last checked notification status. iPhone Focus, Silent mode and notification settings can affect banners and sounds.</Text>
      {state.deviceError && <><Text accessibilityRole="alert" style={{ fontFamily: "Inter_400Regular",color:colors.destructive}}>{state.deviceError}</Text><GlassButton tone="neutral" onPress={refreshNotificationRegistration}><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Retry phone registration</Text></GlassButton></>}
      <OperationalNotice noticeKey="notification-settings-action" label="Notification settings" message={error} pending={state.busy || !state.ready} retry={() => notificationPreferences.refresh()} />
      {!state.ready && <GlassButton tone="neutral" onPress={()=>void notificationPreferences.refresh()}><Text style={{ fontFamily: "Inter_400Regular",color:colors.foreground}}>Retry notification settings</Text></GlassButton>}
    </View>}
  </Panel>;
}
export function MemberNotificationBell({
  status,
}: {
  status?: "on" | "off" | "unknown";
}) {
  const colors = useTheme();
  const label =
    status === "on"
      ? "Phone nudge pop-ups enabled on a recently checked device"
      : status === "off"
        ? "Phone nudge pop-ups off"
        : "Nudge alert status not confirmed";
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
    >
      <Feather
        name={status === "off" ? "bell-off" : "bell"}
        size={18}
        color={status === "on" ? colors.primary : colors.mutedForeground}
      />
      {status !== "on" ? (
        <Text style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground, fontSize: 11 }}>
          {status === "off" ? "Off" : "Not confirmed"}
        </Text>
      ) : null}
    </View>
  );
}
export function useMemberNotificationStatuses(householdId: string | null) {
  const [statuses, setStatuses] = useState<
    Record<string, "on" | "off" | "unknown">
  >({});
  const own = useNotificationPreferences();
  useEffect(() => {
    setStatuses({});
    if (!householdId || !own.userId) return;
    let active = true;
    const refresh = async () => {
      if (AppState.currentState !== "active" && Platform.OS !== "web") return;
      try {
        const { data, error } = await supabase.rpc(
          "get_household_notification_status",
          { p_household_id: householdId },
        );
        if (active)
          setStatuses(
            !error && Array.isArray(data)
              ? Object.fromEntries(data.map((row) => [row.user_id, row.status]))
              : {},
          );
      } catch {
        if (active) setStatuses({});
      }
    };
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, 60000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [householdId, own.userId, own.preferences, own.permission]);
  return statuses;
}
