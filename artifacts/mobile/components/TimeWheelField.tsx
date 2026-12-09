import React, { useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '@/constants/colors';
import { useAccessibilityPreferences } from '@/hooks/useAccessibilityPreferences';
import { GlassModalBackdrop, GlassModalSurface } from '@/components/GlassModalSurface';
import { GlassButton } from '@/components/GlassButton';
import { TaskTimeWheel } from '@/components/TaskTimeWheel';
import { clockToWheel } from '@/lib/timeWheel';

function valid(value: string) { try { clockToWheel(value); return true; } catch { return false; } }
export function timeWheelLabel(value: string) {
  if (!valid(value)) return 'Choose time';
  const hour = Number(value.slice(0, 2));
  return `${hour % 12 || 12}:${value.slice(3)} ${hour >= 12 ? 'PM' : 'AM'}`;
}
export function TimeWheelField({ value, onChange, accessibilityLabel, disabled = false, optional = false, defaultTime = '09:00', timezone, style }: {
  value: string; onChange: (value: string) => void; accessibilityLabel: string; disabled?: boolean; optional?: boolean; defaultTime?: string; timezone?: string; style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme(), { reduceMotion } = useAccessibilityPreferences(), { height } = useWindowDimensions();
  const [open, setOpen] = useState(false), [draft, setDraft] = useState('09:00'), [scrolling, setScrolling] = useState(false);
  const close = () => setOpen(false);
  const start = () => {
    if (disabled) return;
    Keyboard.dismiss(); setScrolling(false); setDraft(valid(value) ? value : valid(defaultTime) ? defaultTime : '09:00'); setOpen(true);
  };
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint="Opens scrolling hour, minute and AM or PM wheels" accessibilityValue={{ text: timeWheelLabel(value) }} accessibilityState={{ disabled, expanded: open }} disabled={disabled} onPress={start} style={[styles.field, { backgroundColor: colors.muted, borderColor: colors.border, opacity: disabled ? 0.45 : 1 }, style]}>
      <Text style={[styles.value, { color: valid(value) ? colors.primary : colors.mutedForeground }]}>{timeWheelLabel(value)}</Text><Feather name="clock" size={18} color={colors.primary} />
    </Pressable>
    <Modal visible={open} transparent statusBarTranslucent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={close}>
      <View style={styles.overlay} accessibilityViewIsModal>
        <GlassModalBackdrop onPress={close} accessibilityLabel="Cancel time selection" />
        <GlassModalSurface style={styles.popup}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{accessibilityLabel}</Text>
          <TaskTimeWheel value={draft} onChange={setDraft} disabled={disabled} compact={height < 600} onScrollingChange={setScrolling} />
          {timezone && <Text style={[styles.zone, { color: colors.mutedForeground }]}>Time zone · {timezone}</Text>}
          {optional && <GlassButton tone="neutral" disabled={disabled} accessibilityLabel={`Clear ${accessibilityLabel.toLowerCase()}`} onPress={() => { if (!disabled) { onChange(''); close(); } }}><Text style={[styles.buttonText, { color: colors.primary }]}>No time</Text></GlassButton>}
          <View style={styles.actions}>
            <GlassButton tone="neutral" accessibilityLabel="Cancel time picker" onPress={close} style={styles.action}><Text style={[styles.buttonText, { color: colors.foreground }]}>Cancel</Text></GlassButton>
            <GlassButton disabled={disabled || scrolling} accessibilityLabel="Confirm time selection" onPress={() => { if (!disabled && !scrolling) { onChange(draft); close(); } }} style={styles.action}><Text style={[styles.buttonText, { color: colors.actionForeground }]}>Done</Text></GlassButton>
          </View>
        </GlassModalSurface>
      </View>
    </Modal>
  </>;
}
const styles = StyleSheet.create({ field: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, value: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 15 }, overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }, popup: { width: '100%', maxWidth: 370, borderRadius: 24, padding: 16, gap: 12 }, title: { fontFamily: 'Inter_600SemiBold', fontSize: 16 }, zone: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' }, actions: { flexDirection: 'row', gap: 10 }, action: { flex: 1 }, buttonText: { fontFamily: 'Inter_500Medium', fontSize: 15 } });
