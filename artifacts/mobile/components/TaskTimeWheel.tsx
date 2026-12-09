import React, { useEffect, useRef } from 'react';
import { FlatList, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/constants/colors';
import { clockToWheel, wheelToClock } from '@/lib/timeWheel';
const ROW = 44;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['AM', 'PM'];
function Wheel({ label, values, index, onChange, disabled, rows, onScrollingChange }: { label: string; values: string[]; index: number; onChange: (index: number) => void; disabled: boolean; rows: number; onScrollingChange: (scrolling: boolean) => void }) {
  const colors = useTheme(), list = useRef<FlatList<string>>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef({ index, onChange, disabled }); current.current = { index, onChange, disabled };
  useEffect(() => { list.current?.scrollToOffset({ offset: index * ROW, animated: false }); }, [index]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const change = (next: number) => {
    const chosen = Math.max(0, Math.min(values.length - 1, next));
    if (!current.current.disabled && chosen !== current.current.index) current.current.onChange(chosen);
  };
  const end = (offset: number) => { const next = Math.max(0, Math.min(values.length - 1, Math.round(offset / ROW))); change(next); onScrollingChange(false); list.current?.scrollToOffset({ offset: next * ROW, animated: false }); };
  const keyboard = Platform.OS === 'web' ? { onKeyDown: (event: { nativeEvent: { key?: string }; preventDefault: () => void }) => { if (event.nativeEvent.key === 'ArrowUp' || event.nativeEvent.key === 'ArrowDown') { event.preventDefault(); change(current.current.index + (event.nativeEvent.key === 'ArrowUp' ? -1 : 1)); } } } : {};
  return <View style={styles.column}><Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
    <View accessibilityRole="adjustable" accessibilityLabel={label} aria-valuemin={0} aria-valuemax={values.length - 1} aria-valuenow={index} aria-valuetext={values[index]} accessibilityValue={{ min: 0, max: values.length - 1, now: index, text: values[index] }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} accessibilityState={{ disabled }} onAccessibilityAction={event => change(current.current.index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))} focusable {...keyboard} style={{ height: ROW * rows }}>
      <FlatList ref={list} data={values} keyExtractor={value => value} scrollEnabled={!disabled} nestedScrollEnabled showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast" bounces={false} contentContainerStyle={{ paddingVertical: ROW * Math.floor(rows / 2) }} getItemLayout={(_, i) => ({ length: ROW, offset: i * ROW, index: i })} initialScrollIndex={index}
        onScroll={Platform.OS === 'web' ? event => { const offset = event.nativeEvent.contentOffset.y; onScrollingChange(true); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => end(offset), 120); } : undefined} scrollEventThrottle={16}
        onScrollBeginDrag={() => onScrollingChange(true)} onMomentumScrollBegin={() => onScrollingChange(true)}
        onMomentumScrollEnd={event => end(event.nativeEvent.contentOffset.y)} onScrollEndDrag={event => { if (!event.nativeEvent.velocity?.y) end(event.nativeEvent.contentOffset.y); }}
        renderItem={({ item, index: row }) => <TouchableOpacity disabled={disabled} accessible={false} onPress={() => change(row)} style={styles.item}><Text style={[styles.value, { color: row === index ? colors.foreground : colors.mutedForeground, opacity: row === index ? 1 : Math.abs(row - index) > 1 ? .35 : .65, fontFamily: row === index ? 'Inter_600SemiBold' : 'Inter_400Regular' }]}>{item}</Text></TouchableOpacity>} />
    </View>
  </View>;
}
export function TaskTimeWheel({ value, onChange, disabled = false, compact = false, onScrollingChange }: { value: string; onChange: (value: string) => void; disabled?: boolean; compact?: boolean; onScrollingChange?: (scrolling: boolean) => void }) {
  const colors = useTheme(), selection = clockToWheel(value), rows = compact ? 3 : 5;
  const moving = useRef(new Set<string>());
  const scrolling = (column: string, active: boolean) => { if (active) moving.current.add(column); else moving.current.delete(column); onScrollingChange?.(moving.current.size > 0); };
  return <View style={[styles.picker, { backgroundColor: colors.card }]}>
    <View pointerEvents="none" style={[styles.rail, { top: 8 + 20 + ROW * Math.floor(rows / 2), backgroundColor: colors.muted }]} />
    <View style={styles.columns}>
      <Wheel onScrollingChange={active => scrolling("Hour", active)} label="Hour" values={HOURS} index={selection.hour} disabled={disabled} rows={rows} onChange={hour => onChange(wheelToClock(hour, selection.minute, selection.period))} />
      <Wheel onScrollingChange={active => scrolling("Minute", active)} label="Minute" values={MINUTES} index={selection.minute} disabled={disabled} rows={rows} onChange={minute => onChange(wheelToClock(selection.hour, minute, selection.period))} />
      <Wheel onScrollingChange={active => scrolling("AM / PM", active)} label="AM / PM" values={PERIODS} index={selection.period} disabled={disabled} rows={rows} onChange={period => onChange(wheelToClock(selection.hour, selection.minute, period))} />
    </View>
  </View>;
}
const styles = StyleSheet.create({ picker: { borderRadius: 16, padding: 8, overflow: 'hidden' }, columns: { flexDirection: 'row', gap: 4 }, column: { flex: 1, minWidth: 0 }, label: { fontFamily: 'Inter_500Medium', fontSize: 11, lineHeight: 20, textAlign: 'center' }, item: { height: ROW, justifyContent: 'center', alignItems: 'center' }, value: { fontSize: 23, fontVariant: ['tabular-nums'] }, rail: { position: 'absolute', left: 4, right: 4, height: ROW, borderRadius: 10 } });
