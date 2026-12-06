import React, { useMemo, useRef } from "react";
import { Animated, PanResponder, Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { shouldDismissNudge } from "@/lib/nudgeDisplay";

/** Dismiss presentation only. The caller keeps the unresolved issue in Alerts. */
export function SwipeAwayNotice({ children, onDismiss }: { children: React.ReactNode; onDismiss: () => void }) {
  const colors = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const x = useRef(new Animated.Value(0)).current;
  const dismissRef = useRef(onDismiss); dismissRef.current = onDismiss;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderMove: (_, g) => { if (!reduceMotion) x.setValue(g.dx); },
    onPanResponderRelease: (_, g) => {
      if (shouldDismissNudge(g.dx, g.vx * 1000)) dismissRef.current();
      x.setValue(0);
    },
    onPanResponderTerminate: () => x.setValue(0),
  }), [reduceMotion, x]);
  return <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }], flexDirection: "row", alignItems: "center", width: "100%", maxWidth: 600, alignSelf: "center", backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14 }}
    accessibilityActions={[{ name: "dismiss", label: "Dismiss notice; keep in Alerts" }]}
    onAccessibilityAction={event => { if (event.nativeEvent.actionName === "dismiss") onDismiss(); }}>
    <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notice" accessibilityHint="Keeps this issue in Alerts until resolved" onPress={onDismiss}
      style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
      <Feather name="x" size={19} color={colors.mutedForeground} />
    </Pressable>
  </Animated.View>;
}
