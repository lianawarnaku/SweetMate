import { FullWindowOverlay } from "react-native-screens";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { useAppContext } from "@/context/AppContext";
import { subscribeCheckboxConfetti, type CheckboxBurst } from "@/lib/checkboxConfetti";

const BURST_DURATION = 3200;
const TIMES = Array.from({ length: 41 }, (_, i) => i / 40);
const PIECES = Array.from({ length: 64 }, (_, i) => {
  const fraction = (n: number) => n - Math.floor(n);
  const seed = fraction((i + 1) * .754878);
  const drag = 7 + fraction((i + 1) * .438579) * 2;
  const launch = 1900 + seed * 1250;
  const fall = 125 + fraction((i + 1) * .56984) * 70;
  const spread = (fraction(i * .618034) * 2 - 1) * (105 + seed * 65);
  const phase = fraction(i * .414214) * Math.PI * 2;
  return {
    shape: Math.floor(i / 2) % 4,
    size: 4 + i % 3,
    end: .86 + seed * .14,
    // Strong initial impulse loses speed quickly, then paper settles at a
    // gentler terminal fall speed. Every piece turns at its own natural apex.
    y: TIMES.map(t => {
      const seconds = t * BURST_DURATION / 1000;
      return fall * seconds - (launch + fall) * (1 - Math.exp(-drag * seconds)) / drag;
    }),
    x: TIMES.map(t => spread * (1 - Math.exp(-t * 15)) + Math.sin(t * 15 + phase) * 14 * t),
    spin: TIMES.map(t => `${(i % 2 ? -1 : 1) * (t * (190 + seed * 210) + Math.sin(t * 12 + phase) * 16 * t)}deg`),
    flutter: TIMES.map(t => .18 + .82 * Math.abs(Math.cos(t * (12 + seed * 8) + phase))),
  };
});
function Burst({ x, y, accent }: CheckboxBurst & { accent: string }) {
  const { width } = useWindowDimensions();
  const inward = Math.max(-125, Math.min(125, (width / 2 - x) * .65));
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: 1, duration: BURST_DURATION, easing: Easing.linear, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [progress]);
  return <View pointerEvents="none" style={{ position: "absolute", left: x, top: y }}>
    {PIECES.map((p, i) => {
      const color = i % 2 === 0 ? "#FFFFFF" : accent;
      const curl = p.shape === 3;
      return <Animated.View key={i} style={{
        position: "absolute", left: -p.size / 2, top: -p.size / 2,
        width: p.shape === 1 ? p.size * .55 : curl ? p.size * 1.3 : p.size,
        height: p.shape === 1 || curl ? p.size * 1.8 : p.shape === 2 ? p.size * .75 : p.size * 1.25,
        borderRadius: p.shape === 1 ? 1 : p.size,
        backgroundColor: curl ? "transparent" : color,
        ...(curl ? { borderWidth: 1.3, borderColor: color, borderBottomColor: color,
          borderTopColor: "transparent", borderRightColor: "transparent" } : {}),
        opacity: progress.interpolate({ inputRange: [0, .008, p.end - .14, p.end], outputRange: [1, 1, 1, 0], extrapolate: "clamp" }),
        transform: [
          { translateX: progress.interpolate({ inputRange: TIMES, outputRange: p.x.map((value, j) => value + inward * (1 - Math.exp(-TIMES[j] * 12))) }) },
          { translateY: progress.interpolate({ inputRange: TIMES, outputRange: p.y }) },
          { rotate: progress.interpolate({ inputRange: TIMES, outputRange: p.spin }) },
          { scaleX: progress.interpolate({ inputRange: TIMES, outputRange: p.flutter }) },
        ],
      }} />;
    })}
  </View>;
}
/** Outside rows so a completed row can depart without clipping its burst. */
export function CheckboxConfetti() {
  const colors = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const { householdId, currentUserId } = useAppContext();
  const scope = `${householdId}:${currentUserId}`;
  const [bursts, setBursts] = useState<(CheckboxBurst & { id: number; scope: string })[]>([]);
  const host = useRef<View>(null);
  const sequence = useRef(0);
  useEffect(() => {
    setBursts([]);
    if (reduceMotion) return;
    let active = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const unsubscribe = subscribeCheckboxConfetti(origin => {
      host.current?.measureInWindow((left, top) => {
        if (!active) return;
        const id = ++sequence.current;
        setBursts(previous => [...previous.slice(-5), { id, scope, x: origin.x - left, y: origin.y - top }]);
        const timer = setTimeout(() => { timers.delete(timer); if (active) setBursts(previous => previous.filter(b => b.id !== id)); }, BURST_DURATION + 100);
        timers.add(timer);
      });
    });
    return () => { active = false; unsubscribe(); timers.forEach(clearTimeout); };
  }, [scope, reduceMotion]);
  const overlay = <View ref={host} collapsable={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.overlay}>
    {!reduceMotion && bursts.filter(b => b.scope === scope).map(b => <Burst key={b.id} x={b.x} y={b.y} accent={colors.accent} />)}
  </View>;
  return Platform.OS === "ios" ? <FullWindowOverlay>{overlay}</FullWindowOverlay> : overlay;
}
const styles = StyleSheet.create({ overlay: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 1000, overflow: "hidden" } });
