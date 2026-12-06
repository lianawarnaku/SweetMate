import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNotificationPreferences, notificationPreferences } from "@/lib/notificationPreferences";
import { useAppPopup } from "@/components/AppPopupProvider";
import React, { useEffect, useSyncExternalStore } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/components/GlassButton";
import { useTheme } from "@/constants/colors";
import { useAppContextSelector } from "@/context/AppContext";
import { SwipeAwayNotice } from "@/components/SwipeAwayNotice";
import { saveFeedback } from "@/lib/saveFeedback";

export function SaveFeedbackNotice({
  scope,
  onlyKey,
  inline = false,
  inbox = false,
}: {
  scope: string;
  onlyKey?: string;
  inline?: boolean;
  inbox?: boolean;
}) {
  const colors = useTheme();
  const { showPopup } = useAppPopup();
  const snapshot = useSyncExternalStore(
    saveFeedback.subscribe,
    saveFeedback.getSnapshot,
    saveFeedback.getSnapshot,
  );
  const issues =
    snapshot.scope === scope
      ? snapshot.issues.filter((issue) =>
          onlyKey
            ? issue.key === onlyKey
            : (inbox || !snapshot.inlineKeys.includes(issue.key)),
        )
      : [];
  useEffect(() => {
    if (!inline || !onlyKey) return;
    saveFeedback.showInline(scope, onlyKey, true);
    return () => saveFeedback.showInline(scope, onlyKey, false);
  }, [scope, onlyKey, inline]);
  const failed = issues.filter((issue) => (inbox || !issue.bannerDismissed) && (inbox || issue.phase === "failed"));
  const reviewable = failed.find(issue => issue.resolution);
  if (!failed.length) return null;
  const actionLabel = reviewable ? "Review" : failed.length === 1 ? failed[0].actionLabel ?? "Retry" : "Retry";
  const labels = [...new Set(failed.map((issue) => issue.label))];
  const message =
    failed.length === 1 && failed[0].failureMessage
      ? failed[0].failureMessage
      : `Save not confirmed · ${labels.join(", ")}`;
  const notice = (
    <View
      testID="save-feedback-notice"
      style={[
        styles.notice,
        { backgroundColor: colors.card, borderColor: colors.border, borderWidth: inbox ? 1 : 0 },
        inline && styles.inline,
      ]}
    >
      <View style={styles.copy}>
        <Text
          accessibilityRole={failed.length ? "alert" : undefined}
          accessibilityLiveRegion="polite"
          style={[
            styles.message,
            {
              color: failed.length
                ? colors.destructive
                : colors.mutedForeground,
            },
          ]}
        >
          {inbox && failed.every(issue => issue.phase === "pending") ? `Retrying · ${labels.join(", ")}` : message}
        </Text>

      </View>
      {failed.some(issue => issue.phase === "failed") && (
        <GlassButton
          tone="neutral"
          accessibilityLabel={reviewable ? "Review rejected saved change" : failed.every(issue => issue.key.startsWith("status:")) ? `${actionLabel} ${labels.join(", ")}` : "Retry failed saves"}
          onPress={() => {
            if (!reviewable?.resolution) { void Promise.all(failed.map(issue => saveFeedback.retry(scope, issue.key))); return; }
            const resolution = reviewable.resolution;
            showPopup({ title: `Review ${reviewable.label.toLowerCase()} save`, message: resolution.message, actions: [
              { label: "Cancel" },
              { label: "Keep saved household data", primary: true, onPress: async () => {
                await saveFeedback.resolve(scope, reviewable.key, resolution.token).catch(() => showPopup({ title: "Couldn’t resolve this saved change", message: "The change is still kept on this device. Reopen the review and try again.", actions: [{ label: "OK" }] }));
              } },
            ] });
          }}
          style={styles.retry}
        >
          <Text style={[styles.retryText, { color: colors.foreground }]}>
            {actionLabel}
          </Text>
        </GlassButton>
      )}
    </View>
  );
  if (inbox) return notice;
  return <SwipeAwayNotice onDismiss={() => saveFeedback.dismiss(scope, failed.map(issue => issue.key))}>{notice}</SwipeAwayNotice>;
}
export function AppSaveFeedback() {
  const notificationState = useNotificationPreferences();
  useEffect(() => {
    saveFeedback.connectDismissalStorage({
      load: async scope => {
        const value = JSON.parse(await AsyncStorage.getItem(`sweetmate.notice-dismissals.v1:${scope}`) ?? "[]");
        return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : [];
      },
      save: (scope, keys) => AsyncStorage.setItem(`sweetmate.notice-dismissals.v1:${scope}`, JSON.stringify(keys)),
    });
  }, []);
  const { userId, householdId } = useAppContextSelector((context) => ({
    userId: context.currentUserId,
    householdId: context.householdId,
  }));
  const scope = userId && householdId ? `${userId}:${householdId}` : "";
  const feedback = useSyncExternalStore(saveFeedback.subscribe, saveFeedback.getSnapshot, saveFeedback.getSnapshot);
  useEffect(() => {
    if (feedback.scope !== scope || notificationState.userId !== userId || !notificationState.ready) return;
    saveFeedback.reportStatus(scope, "status:phone-notifications", "Phone notifications", notificationState.deviceError || notificationState.error || null, async () => { await notificationPreferences.refresh(); });
  }, [scope, feedback.scope, userId, notificationState.userId, notificationState.ready, notificationState.deviceError, notificationState.error]);
  const insets = useSafeAreaInsets(),
    path = usePathname();
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void saveFeedback.retry(scope);
    });
    return () => listener.remove();
  }, [scope]);
  if (path === "/alerts") return null;
  const tab = [
    "/",
    "/group",
    "/shopping",
    "/expenses",
    "/borrow",
    "/points",
  ].includes(path);
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.position,
        { bottom: insets.bottom + (tab ? 88 : 12), right: tab ? 88 : 16 },
      ]}
    >
      <SaveFeedbackNotice scope={scope} />
    </View>
  );
}
const styles = StyleSheet.create({
  position: { position: "absolute", left: 16, right: 16, zIndex: 1100 },
  notice: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  inline: { maxWidth: undefined },
  copy: { flex: 1, minWidth: 0 },
  message: { fontFamily: "Inter_500Medium", fontSize: 14, lineHeight: 20 },
  retry: {
    minWidth: 64,
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  retryText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});
