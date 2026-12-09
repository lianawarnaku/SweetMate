import { FullWindowOverlay } from "react-native-screens";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { useAppContext } from "@/context/AppContext";
import { subscribeCheckboxConfetti, type CheckboxBurst } from "@/lib/checkboxConfetti";

const PALETTE = ["#FFCA55", "#FF6B8B", "#68DCC4", "#9C8CFF", "#63C9FF", "#FFA45C"];
const PIECES = Array.from({ length: 28 }, (_, i) => {
  const spread = ((i * 0.618034) % 1) * 2 - 1;
  return { x: spread * (75 + i % 5 * 15), rise: 65 + i % 7 * 14, spin: (i % 2 ? -1 : 1) * (240 + i * 19) };
});
function Burst({ x, y }: CheckboxBurst) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [progress]);
  return <View pointerEvents="none" style={{ position: "absolute", left: x, top: y }}>
    {PIECES.map((p, i) => <Animated.View key={i} style={{
      position: "absolute", left: -3, top: -3, width: i % 3 === 0 ? 5 : 7, height: i % 3 === 0 ? 5 : 11,
      borderRadius: i % 3 === 0 ? 3 : 2, backgroundColor: PALETTE[i % PALETTE.length],
      opacity: progress.interpolate({ inputRange: [0, .04, .65, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateX: progress.interpolate({ inputRange: [0, .2, .5, 1], outputRange: [0, p.x * .5, p.x * .85, p.x] }) },
        { translateY: progress.interpolate({ inputRange: [0, .15, .35, .55, .8, 1], outputRange: [0, -p.rise * .7, -p.rise, -p.rise * .85, -p.rise * .25, 65] }) },
        { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${p.spin}deg`] }) },
        { scale: progress.interpolate({ inputRange: [0, .08, .75, 1], outputRange: [.3, 1, 1, .6] }) },
      ],
    }} />)}
  </View>;
}
/** Outside rows so a completed row can depart without clipping its burst. */
export function CheckboxConfetti() {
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
        const timer = setTimeout(() => { timers.delete(timer); if (active) setBursts(previous => previous.filter(b => b.id !== id)); }, 1150);
        timers.add(timer);
      });
    });
    return () => { active = false; unsubscribe(); timers.forEach(clearTimeout); };
  }, [scope, reduceMotion]);
  const overlay = <View ref={host} collapsable={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.overlay}>
    {!reduceMotion && bursts.filter(b => b.scope === scope).map(b => <Burst key={b.id} x={b.x} y={b.y} />)}
  </View>;
  return Platform.OS === "ios" ? <FullWindowOverlay>{overlay}</FullWindowOverlay> : overlay;
}
const styles = StyleSheet.create({ overlay: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 1000, overflow: "hidden" } });
