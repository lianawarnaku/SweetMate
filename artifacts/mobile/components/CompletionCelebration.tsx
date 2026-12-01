import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/constants/colors';
import { useAccessibilityPreferences } from '@/hooks/useAccessibilityPreferences';
import { ChecklistComplete } from '@/components/ChecklistComplete';
import { finishedTaskSet, type CompletionTask } from '@/lib/completionCelebration';

export function CompletionCelebration({ scope, tasks, group = false }: { scope: string; tasks: CompletionTask[]; group?: boolean }) {
  const colors = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const previous = useRef({ scope, tasks });
  const [visible, setVisible] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const signature = JSON.stringify(tasks);
  useEffect(() => {
    const celebrate = previous.current.scope === scope && finishedTaskSet(previous.current.tasks, tasks);
    previous.current = { scope, tasks };
    if (!celebrate) { setVisible(false); return; }
    setVisible(true);
    progress.setValue(0);
    if (!reduceMotion) Animated.timing(progress, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const timer = setTimeout(() => setVisible(false), 3100);
    return () => { clearTimeout(timer); progress.stopAnimation(); };
  }, [scope, signature, reduceMotion, progress]);
  if (!visible) return null;
  return <View pointerEvents="none" style={styles.overlay}>
    {!reduceMotion && Array.from({ length: group ? 54 : 36 }, (_, i) => <Animated.View key={i} accessible={false} style={[styles.piece, {
      left: `${((i * .618034) % 1) * 100}%`, backgroundColor: colors.mutedForeground,
      opacity: progress.interpolate({ inputRange: [0, .12, .75, 1], outputRange: [0, .65, .5, 0] }),
      transform: [{ translateY: progress.interpolate({inputRange:[0,1],outputRange:[-30,580]}) },
        { translateX: progress.interpolate({inputRange:[0,1],outputRange:[0,(i % 2 ? 1 : -1) * (20 + i)]}) },
        { rotate: progress.interpolate({inputRange:[0,1],outputRange:['0deg',`${120 + i * 29}deg`]}) }],
    }]} />)}
    <View style={[styles.message, { backgroundColor: colors.background }]}>
      <ChecklistComplete />
      {group && <Text style={[styles.team, { color: colors.mutedForeground }]}>Nice teamwork, everyone.</Text>}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 30, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  piece: { position: 'absolute', top: 0, width: 6, height: 10, borderRadius: 2 },
  message: { width: '90%', maxWidth: 400, borderRadius: 24, paddingBottom: 20 },
  team: { fontFamily: 'Inter_400Regular', fontSize: 16, textAlign: 'center', paddingHorizontal: 20 },
});
