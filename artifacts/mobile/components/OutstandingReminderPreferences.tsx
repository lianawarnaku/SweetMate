import React, { useRef, useState } from "react";
import { View, Text } from "react-native";
import { useTheme } from "@/constants/colors";
import { AppSwitch } from "./AppSwitch";
import { GlassButton } from "./GlassButton";
import {
  outstandingReminders,
  useOutstandingReminders,
} from "@/lib/outstandingReminderStore";
import {
  requestSweetMateNotifications,
  refreshNotificationRegistration,
} from "@/lib/notificationDevice";
export function OutstandingReminderPreferences() {
  const state = useOutstandingReminders(),
    colors = useTheme();
  const running = useRef(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function toggle(key: "expenses" | "borrowing", value: boolean) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      if (value && !(await requestSweetMateNotifications())) {
        setError(
          "Enable phone notifications in iPhone settings to receive SweetMate nudges.",
        );
        return;
      }
      await outstandingReminders.save({ [key]: value });
      refreshNotificationRegistration();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save reminders.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 12, marginTop: 20 }}>
      <Text
        accessibilityRole="header"
        style={{
          color: colors.foreground,
          fontFamily: "Inter_600SemiBold",
          fontSize: 17,
        }}
      >
        SweetMate reminders
      </Text>
      <Text
        style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground, fontSize: 13, lineHeight: 19 }}
      >
        Optional · A little nudge for old expenses and borrowed items. Off until
        you choose to enable them.
      </Text>
      {(["expenses", "borrowing"] as const).map((key) => (
        <View
          key={key}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            minHeight: 48,
          }}
        >
          <Text
            style={{
              flex: 1,
              color: colors.foreground,
              fontFamily: "Inter_500Medium",
              fontSize: 15,
            }}
          >
            {key === "expenses" ? "Outstanding expenses" : "Borrowed items"}
          </Text>
          <AppSwitch
            accessibilityLabel={
              key === "expenses"
                ? "Weekly outstanding expense reminders"
                : "Weekly borrowed item reminders"
            }
            value={state.settings[key]}
            disabled={!state.ready || state.busy || busy}
            onValueChange={(v) => void toggle(key, v)}
          />
        </View>
      ))}
      <Text
        style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground, fontSize: 12, lineHeight: 18 }}
      >
        At most one combined nudge per week, between 10 AM and 6 PM in your
        timezone. Names, amounts, and item details stay inside SweetMate. New
        users get a week before the first nudge.
      </Text>
      <Text
        style={{ fontFamily: "Inter_400Regular", color: colors.mutedForeground, fontSize: 12, lineHeight: 18 }}
      >
        Remind me later pauses that item’s notifications for 7 days. The item
        stays visible until it’s paid or returned.
      </Text>
      {!!(error || state.error) && (
        <Text accessibilityRole="alert" style={{ fontFamily: "Inter_400Regular", color: colors.destructive }}>
          {error || state.error}
        </Text>
      )}
      {!state.ready && (
        <GlassButton
          tone="neutral"
          onPress={() => void outstandingReminders.refresh()}
        >
          <Text style={{ fontFamily: "Inter_400Regular", color: colors.foreground }}>
            Retry reminder settings
          </Text>
        </GlassButton>
      )}
    </View>
  );
}
