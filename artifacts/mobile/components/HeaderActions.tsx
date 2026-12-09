import { unreadNudge } from "@/lib/alertInbox";
import { useOpenSettingsDrawer } from "@/components/SettingsDrawer";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useSyncExternalStore } from "react";
import { saveFeedback } from "@/lib/saveFeedback";
import { StyleSheet, View } from "react-native";

import { GlassControlSurface } from "@/components/GlassControlSurface";
import { SmoothPressable } from "@/components/SmoothPressable";
import { useTheme } from "@/constants/colors";
import { useAppContextSelector } from "@/context/AppContext";

export function HeaderActions() {
  const colors = useTheme();
  const openSettingsDrawer = useOpenSettingsDrawer();
  const { currentProposedChart, currentUserId, householdId, nudges, appAlerts } =
    useAppContextSelector((context) => ({
      currentProposedChart: context.currentProposedChart,
      currentUserId: context.currentUserId,
      householdId: context.householdId,
      nudges: context.nudges,
      appAlerts: context.appAlerts,
    }));
  const status = useSyncExternalStore(saveFeedback.subscribe, saveFeedback.getSnapshot, saveFeedback.getSnapshot);
  const hasStatusIssue = status.scope === `${currentUserId}:${householdId}` && status.issues.some(issue => issue.attentionRequired);
  const hasPendingAlert = hasStatusIssue ||
    currentProposedChart?.status === "pending" ||
    nudges.some(
      (nudge) => unreadNudge(nudge, currentUserId, appAlerts),
    ) ||
    appAlerts.some((alert) => !alert.readAt && (!alert.recipientId || alert.recipientId === currentUserId));

  return (
    <View style={styles.cluster}>
      <SmoothPressable
        accessibilityRole="button"
        accessibilityLabel={hasPendingAlert ? "Open household alerts, unread alerts available" : "Open household alerts"}
        accessibilityHint="Shows household reminders and updates"
        onPress={() => router.push("/alerts")}
        containerStyle={styles.hitArea}
        style={styles.button}
      >
        <GlassControlSurface borderless pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
        <Feather name="bell" size={20} color={colors.foreground} />
        {hasPendingAlert && (
          <View
            style={[
              styles.badge,
              {
                backgroundColor: colors.destructive,
                borderColor: colors.muted,
              },
            ]}
          />
        )}
      </SmoothPressable>
      <SmoothPressable
        accessibilityRole="button"
        accessibilityLabel="Open settings"
        accessibilityHint="Opens appearance, accessibility, and account settings"
        onPress={() => openSettingsDrawer ? openSettingsDrawer() : router.push("/settings")}
        containerStyle={styles.hitArea}
        style={styles.button}
      >
        <GlassControlSurface borderless pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
        <Feather name="settings" size={20} color={colors.foreground} />
      </SmoothPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  cluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hitArea: {
    width: 44,
    height: 44,
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    right: 9,
    top: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
