import { emitCheckboxConfetti, measureCheckboxCenter } from "@/lib/checkboxConfetti";
import { Feather } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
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

export type CheckboxConfettiHandle = { celebrate: () => void };

type CheckCircleState = "idle" | "checked" | "overdue";

export function GlassCheckCircle({
  state = "idle",
  size = 24,
  burstRef,
}: {
  state?: CheckCircleState;
  size?: number;
  burstRef?: Ref<CheckboxConfettiHandle>;
}) {
  const colors = useTheme();
  const activeColor = state === "overdue" ? colors.primary : colors.action;
  const active = state !== "idle";
  const { reduceMotion } = useAccessibilityPreferences();
  const previousState = useRef(state);
  const anchor = useRef<View>(null);
  const checkScale = useSharedValue(1);

  useEffect(() => {
    const newlyChecked = state === "checked" && previousState.current !== "checked";
    previousState.current = state;
    cancelAnimation(checkScale);
    checkScale.value = 1;
    if (newlyChecked && !reduceMotion) {
      checkScale.value = 0.7;
      checkScale.value = withSequence(
        withTiming(1.16, { duration: 110, easing: Easing.out(Easing.cubic) }),
        withSpring(1, { duration: 160, dampingRatio: 0.7 }),
      );
    }
    return () => { cancelAnimation(checkScale); };
  }, [checkScale, reduceMotion, state]);

  // Emit from the accepted tap, before completion can remount/reorder this row.
  // The measurement callback deliberately survives that remount.
  useImperativeHandle(burstRef, () => ({ celebrate() {
    if (state === "checked" || reduceMotion) return;
    measureCheckboxCenter(anchor.current, emitCheckboxConfetti);
  } }), [state, reduceMotion]);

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
          borderColor: colors.primary,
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
            backgroundColor: active
              ? state === "checked" ? activeColor : activeColor + "26"
              : colors.primary + "12",
          },
        ]}
      />
      {active ? (
        <Animated.View style={checkStyle}>
          <Feather
            name={state === "overdue" ? "alert-circle" : "check"}
            size={Math.max(11, size * 0.5)}
            color={state === "checked" ? colors.actionForeground : activeColor}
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
