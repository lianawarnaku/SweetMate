import { emitCheckboxConfetti } from "@/lib/checkboxConfetti";
import { Feather } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";

type CheckCircleState = "idle" | "checked" | "overdue";

export function GlassCheckCircle({
  state = "idle",
  size = 24,
}: {
  state?: CheckCircleState;
  size?: number;
}) {
  const colors = useTheme();
  const activeColor = colors.coloredRows ? (state === "overdue" ? "#704B00" : colors.accentDark) : state === "overdue" ? colors.primary : colors.success;
  const active = state !== "idle";
  const { reduceMotion } = useAccessibilityPreferences();
  const previousState = useRef(state);
  const anchor = useRef<View>(null);
  const checkScale = useSharedValue(1);

  useEffect(() => {
    let active = true;
    const newlyChecked = state === "checked" && previousState.current !== "checked";
    previousState.current = state;
    cancelAnimation(checkScale);
    checkScale.value = 1;
    if (newlyChecked && !reduceMotion) {
      anchor.current?.measureInWindow((x, y, width, height) => {
        if (active && width > 0 && height > 0) emitCheckboxConfetti({ x: x + width / 2, y: y + height / 2 });
      });
      checkScale.value = 0.7;
      checkScale.value = withSequence(
        withTiming(1.16, { duration: 110, easing: Easing.out(Easing.cubic) }),
        withSpring(1, { duration: 160, dampingRatio: 0.7 }),
      );
    }
    return () => { active = false; cancelAnimation(checkScale); };
  }, [checkScale, reduceMotion, state]);

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  return (
    <View
      ref={anchor}
      collapsable={false}
      pointerEvents="none"
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: active ? activeColor : colors.coloredRows ? colors.accentDark : colors.mutedForeground,
        },
      ]}
    >
      <BlurView
        intensity={42}
        tint="dark"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: size / 2, overflow: "hidden" },
        ]}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: size / 2,
            overflow: "hidden",
            backgroundColor: colors.coloredRows && state === "checked" ? activeColor : active
              ? activeColor + "26"
              : colors.foreground + "09",
          },
        ]}
      />
      {active ? (
        <Animated.View style={checkStyle}>
          <Feather
            name={state === "overdue" ? "alert-circle" : "check"}
            size={Math.max(11, size * 0.5)}
            color={colors.coloredRows && state === "checked" ? "#FFFFFF" : activeColor}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    borderWidth: 1.7,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
