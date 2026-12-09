import { FullWindowOverlay } from "react-native-screens";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { useAppContext } from "@/context/AppContext";
import { subscribeCheckboxConfetti, type CheckboxBurst } from "@/lib/checkboxConfetti";

const PIECES = Array.from({ length: 48 }, (_, i) => {
  const fraction = (n: number) => n - Math.floor(n);
  return {
    x: (fraction(i * .618034) * 2 - 1) * (100 + i % 5 * 14),
    rise: 45 + fraction((i + 1) * .754878) * 115,
    fall: 100 + fraction((i + 1) * .438579) * 130,
    spin: (i % 2 ? -1 : 1) * (190 + fraction(i * .56984) * 450),
    shape: Math.floor(i / 2) % 4,
    size: 4 + i % 3,
  };
});
function Burst({ x, y, accent }: CheckboxBurst & { accent: string }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: 1, duration: 1650, easing: Easing.linear, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [progress]);
  return <View pointerEvents="none" style={{ position: "absolute", left: x, top: y }}>
    {PIECES.map((p, i) => <Animated.View key={i} style={{
      position: "absolute", left: -p.size / 2, top: -p.size / 2,
      width: p.shape === 3 ? 0 : p.size,
      height: p.shape === 3 ? 0 : p.shape === 1 ? p.size * 1.8 : p.size,
      borderRadius: p.shape === 2 ? p.size / 2 : 0,
      backgroundColor: p.shape === 3 ? "transparent" : i % 2 === 0 ? "#FFFFFF" : accent,
      ...(p.shape === 3 ? { borderLeftWidth: p.size / 2, borderRightWidth: p.size / 2, borderBottomWidth: p.size,
        borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: i % 2 === 0 ? "#FFFFFF" : accent } : {}),
      opacity: progress.interpolate({ inputRange: [0, .025, .72, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateX: progress.interpolate({ inputRange: [0, .12, .32, .65, 1], outputRange: [0, p.x * .55, p.x * .85, p.x, p.x * 1.08] }) },
        { translateY: progress.interpolate({ inputRange: [0, .12, .3, .5, .75, 1], outputRange: [0, -p.rise * .75, -p.rise, -p.rise * .65, p.fall * .2, p.fall] }) },
        { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${p.spin}deg`] }) },
        { scaleX: progress.interpolate({ inputRange: [0, .12, .35, .58, .8, 1], outputRange: [.5, 1, .25, .95, .3, .7] }) },
      ],
    }} />)}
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
        const timer = setTimeout(() => { timers.delete(timer); if (active) setBursts(previous => previous.filter(b => b.id !== id)); }, 1750);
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
