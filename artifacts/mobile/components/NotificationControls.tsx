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
  TextInput,
  View,
} from "react-native";
import { useTheme } from "@/constants/colors";
import { Surface } from "./Surface";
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
import { formatQuietTime, parseQuietTime } from "@/lib/notificationPolicy";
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
              Get reminded about chores and shared expenses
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
            {error || state.error ? (
              <Text
                accessibilityRole="alert"
                style={{ color: colors.destructive }}
              >
                {error || state.error}
              </Text>
            ) : null}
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
              <Text style={{ color: colors.primaryForeground }}>
                Enable notifications
              </Text>
            </GlassButton>
            <GlassButton tone="neutral" onPress={later}>
              <Text style={{ color: colors.foreground }}>Not now</Text>
            </GlassButton>
          </GlassModalSurface>
        </ScrollView>
      </View>
    </Modal>
  );
}
export function NotificationPreferencesPanel() {
  const state = useNotificationPreferences(),
    p = state.preferences,
    colors = useTheme();
  const [start, setStart] = useState(formatQuietTime(p.quiet_start)),
    [end, setEnd] = useState(formatQuietTime(p.quiet_end)),
    [error, setError] = useState("");
  useEffect(() => {
    setStart(formatQuietTime(p.quiet_start));
    setEnd(formatQuietTime(p.quiet_end));
  }, [p.quiet_start, p.quiet_end, state.userId]);
  const disabled = !state.ready || state.busy;
  const row = (
    key: "chores" | "expenses" | "housemate_nudges" | "quiet_enabled",
    label: string,
  ) => (
    <View
      key={key}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        minHeight: 48,
      }}
    >
      <Text
        style={{
          color: colors.foreground,
          fontFamily: "Inter_500Medium",
          fontSize: 15,
          flex: 1,
        }}
      >
        {label}
      </Text>
      <Switch
        accessibilityLabel={label}
        disabled={disabled}
        value={p[key]}
        onValueChange={(value) => {
          void notificationPreferences.save({ [key]: value });
        }}
        trackColor={{ true: colors.primary, false: colors.border }}
      />
    </View>
  );
  return (
    <Surface
      style={{
        padding: 18,
        gap: 12,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 16,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{
          color: colors.foreground,
          fontFamily: "Inter_600SemiBold",
          fontSize: 18,
        }}
      >
        Nudge notifications
      </Text>
      <Text style={{ color: colors.mutedForeground, fontSize: 14 }}>
        Only when someone nudges you. Nudges always stay in your in-app inbox;
        these controls manage pop-up alerts. Your household sees only your last
        checked alert status, not your device details.
      </Text>
      <Text
        accessibilityLiveRegion="polite"
        style={{ color: colors.foreground }}
      >
        Phone alerts:{" "}
        {
          {
            enabled: "Enabled",
            disabled: "Off in phone settings",
            quiet: "Quiet delivery only",
            not_requested: "Not enabled yet",
            checking: "Checking…",
            unavailable:
              "Available on iPhone; in-app nudges remain available here",
          }[state.permission]
        }
      </Text>
      {Platform.OS === "ios" &&
      state.permission !== "enabled" &&
      state.permission !== "unavailable" ? (
        <GlassButton
          disabled={disabled}
          onPress={() => {
            void (
              state.permission === "not_requested"
                ? enableNotifications()
                : openNotificationSettings()
            ).catch(() => setError("Could not open phone settings."));
          }}
        >
          <Text style={{ color: colors.primaryForeground }}>
            {state.permission === "not_requested"
              ? "Enable notifications"
              : "Open phone settings"}
          </Text>
        </GlassButton>
      ) : null}
      {row("housemate_nudges", "Housemate nudge alerts")}
      {row("chores", "Chore nudges")}
      {row("expenses", "Expense nudges")}
      {row("quiet_enabled", "Quiet hours")}
      {p.quiet_enabled ? (
        <>
          <Text style={{ color: colors.mutedForeground }}>
            Quiet hours use {p.timezone}. Enter 24-hour times.
          </Text>
          {Intl.DateTimeFormat().resolvedOptions().timeZone !== p.timezone ? (
            <GlassButton
              tone="neutral"
              disabled={disabled}
              onPress={() => {
                void notificationPreferences.save({
                  timezone:
                    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
                });
              }}
            >
              <Text style={{ color: colors.foreground }}>
                Use current time zone
              </Text>
            </GlassButton>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            {(
              [
                ["Start", start, setStart],
                ["End", end, setEnd],
              ] as const
            ).map(([label, value, setValue]) => (
              <View key={label} style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: colors.foreground }}>{label}</Text>
                <TextInput
                  accessibilityLabel={`Quiet hours ${label.toLowerCase()}`}
                  value={value}
                  onChangeText={setValue}
                  editable={!disabled}
                  placeholder="22:00"
                  placeholderTextColor={colors.mutedForeground}
                  maxLength={5}
                  style={{
                    color: colors.foreground,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    minHeight: 48,
                    padding: 12,
                  }}
                />
              </View>
            ))}
          </View>
          <GlassButton
            tone="neutral"
            disabled={disabled}
            onPress={() => {
              const a = parseQuietTime(start),
                b = parseQuietTime(end);
              if (a === null || b === null || a === b) {
                setError(
                  "Enter different start and end times, such as 22:00 and 08:00.",
                );
                return;
              }
              setError("");
              void notificationPreferences.save({
                quiet_start: a,
                quiet_end: b,
              });
            }}
          >
            <Text style={{ color: colors.foreground }}>Save quiet hours</Text>
          </GlassButton>
        </>
      ) : null}
      <Text style={{ color: colors.mutedForeground }}>
        Focus, Silent mode and Scheduled Summary can affect alerts. Open
        Settings → Notifications → SweetMate to choose banners, Lock Screen and
        sounds.
      </Text>
      {state.deviceError ? (
        <>
          <Text accessibilityRole="alert" style={{ color: colors.destructive }}>
            {state.deviceError}
          </Text>
          <GlassButton tone="neutral" onPress={refreshNotificationRegistration}>
            <Text style={{ color: colors.foreground }}>
              Retry phone registration
            </Text>
          </GlassButton>
        </>
      ) : null}
      {state.error || error ? (
        <Text accessibilityRole="alert" style={{ color: colors.destructive }}>
          {state.error || error}
        </Text>
      ) : null}
      {!state.ready ? (
        <GlassButton
          tone="neutral"
          onPress={() => {
            void notificationPreferences.refresh();
          }}
        >
          <Text style={{ color: colors.foreground }}>
            Retry notification settings
          </Text>
        </GlassButton>
      ) : null}
    </Surface>
  );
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
        <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>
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
