import React, { useState, type ReactNode, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '@/constants/colors';

/** A solid group of related choices, matching the essentials-first preview. */
export function FormRowGroup({ children }: { children: ReactNode }) {
  const colors = useTheme();
  return <View style={[styles.group, { backgroundColor: colors.secondary }]}>{children}</View>;
}

/** Keep labels, values and arrows together; expansion preserves parent form state. */
export function FormDisclosure({ title, summary, children, defaultOpen = false, icon, grouped = false, last = false }: {
  title: string; summary?: string; children: ReactNode; defaultOpen?: boolean;
  icon?: ComponentProps<typeof Feather>['name']; grouped?: boolean; last?: boolean;
}) {
  const colors = useTheme(), [open, setOpen] = useState(defaultOpen);
  return <View style={[styles.section, { borderBottomColor: colors.border }, grouped && last && styles.noDivider]}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={summary} accessibilityState={{ expanded: open }} onPress={() => setOpen(v => !v)} style={styles.row}>
      {icon ? <Feather name={icon} size={17} color={colors.primary} /> : null}
      <Text style={[styles.title, { color: grouped ? colors.foreground : colors.primary }]}>{title}</Text>
      {summary ? <Text style={[styles.summary, { color: grouped ? colors.primary : colors.mutedForeground }]}>{summary}</Text> : null}
      <Feather name={open ? 'chevron-up' : 'chevron-down'} size={17} color={colors.primary} />
    </Pressable>
    {open ? <View style={styles.content}>{children}</View> : null}
  </View>;
}
const styles = StyleSheet.create({
  group: { borderRadius: 20, paddingHorizontal: 14 },
  section: { borderBottomWidth: StyleSheet.hairlineWidth },
  noDivider: { borderBottomWidth: 0 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 10, paddingVertical: 10 },
  title: { fontFamily: 'Inter_500Medium', fontSize: 14, flexShrink: 0 },
  summary: { fontFamily: 'Inter_400Regular', fontSize: 14, flexShrink: 1, textAlign: 'left' },
  content: { gap: 12, paddingBottom: 16 },
});
