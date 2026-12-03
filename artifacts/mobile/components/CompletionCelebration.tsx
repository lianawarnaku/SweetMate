import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTheme } from '@/constants/colors';
import { useAccessibilityPreferences } from '@/hooks/useAccessibilityPreferences';
import { finishedTaskSet, type CompletionTask } from '@/lib/completionCelebration';

const fraction = (value: number) => value - Math.floor(value);

export function CompletionCelebration({ scope, tasks, group = false }: { scope: string; tasks: CompletionTask[]; group?: boolean }) {
  const colors = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const { width, height } = useWindowDimensions();
  // Independent sequences scatter the release without reshuffling on rerender.
  const particles = useMemo(() => Array.from({ length: group ? 54 : 36 }, (_, i) => ({
    left: 4 + fraction(i * .618034) * 92,
    startY: -.12 + fraction((i + 1) * .754878) * .34,
    drift: (fraction((i + 1) * .56984) * 2 - 1) * .2,
    delay: .01 + fraction((i + 1) * .438579) * .14,
    finish: .78 + fraction((i + 1) * .819173) * .2,
    rotation: fraction((i + 1) * .328173) * 360,
    spin: (i % 2 ? 1 : -1) * (180 + fraction((i + 1) * .671043) * 360),
    width: 4 + i % 3,
    height: 7 + i % 5,
  })), [group]);
  const previous = useRef({ scope, tasks });
  const [visible, setVisible] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const signature = JSON.stringify(tasks);
  useEffect(() => {
    const celebrate = previous.current.scope === scope && finishedTaskSet(previous.current.tasks, tasks);
    previous.current = { scope, tasks };
    if (!celebrate) { setVisible(false); return; }
    AccessibilityInfo.announceForAccessibility(group ? 'All household chores are complete.' : 'All tasks are complete.');
    if (reduceMotion) { setVisible(false); return; }
    setVisible(true);
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: true }).start();
    const timer = setTimeout(() => setVisible(false), 2800);
    return () => { clearTimeout(timer); progress.stopAnimation(); };
  }, [scope, signature, reduceMotion, progress, group]);
  if (!visible || reduceMotion) return null;
  return <View testID="completion-confetti" pointerEvents="none" style={styles.overlay} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {particles.map((particle, i) => <Animated.View key={i} accessible={false} style={[styles.piece, {
      left: `${particle.left}%`, width: particle.width, height: particle.height, backgroundColor: colors.mutedForeground,
      opacity: progress.interpolate({ inputRange: [0, particle.delay, particle.delay + .04, particle.finish - .1, particle.finish], outputRange: [0, 0, .7, .55, 0], extrapolate: 'clamp' }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, particle.delay, particle.finish, 1], outputRange: [particle.startY * height, particle.startY * height, height + 100, height + 100] }) },
        { translateX: progress.interpolate({ inputRange: [0, particle.delay, .5, 1], outputRange: [0, 0, particle.drift * width * .35, particle.drift * width] }) },
        { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: [`${particle.rotation}deg`, `${particle.rotation + particle.spin}deg`] }) }],
    }]} />)}
  </View>;
}
const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 30, overflow: 'hidden' },
  piece: { position: 'absolute', top: 0, borderRadius: 2 },
});
