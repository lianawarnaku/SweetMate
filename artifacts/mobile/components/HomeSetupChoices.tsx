import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme } from "@/constants/colors";
import { setupChipColors } from "@/lib/setupChips";
import type { HousingType } from "@/context/AppContext";

export const HOME_TYPE_CHOICES: { key: HousingType; label: string; description: string; icon: keyof typeof Feather.glyphMap }[] = [
  { key: "traditional", label: "Regular dorm", description: "Shared room and communal bathroom", icon: "users" },
  { key: "suite", label: "Suite-style", description: "Private rooms with an en-suite bathroom", icon: "home" },
  { key: "apartment", label: "Apartment", description: "Full kitchen, bathroom, and living area", icon: "grid" },
  { key: "other", label: "Other", description: "Customize your shared space", icon: "more-horizontal" },
];

export function HomeTypeChoices({ value, onChange, disabled = false }: { value: HousingType | null; onChange: (value: HousingType) => void; disabled?: boolean }) {
  const colors = useTheme();
  return <View accessibilityRole="radiogroup" style={styles.types}>
    {HOME_TYPE_CHOICES.map(option => <Pressable key={option.key} accessibilityRole="radio" accessibilityLabel={option.label}
      accessibilityHint={option.description} accessibilityState={{ checked: value === option.key, disabled }}
      disabled={disabled} onPress={() => onChange(option.key)}
      style={[styles.type, setupChipColors(colors, value === option.key), { opacity: disabled ? 0.42 : 1 }]}>
      <View style={styles.typeHeading}><Feather name={option.icon} size={22} color={colors.foreground} />
        {value === option.key && <Feather name="check" size={17} color={colors.foreground} />}</View>
      <Text style={[styles.typeLabel, { color: colors.foreground }]}>{option.label}</Text>
      <Text style={[styles.description, { color: colors.mutedForeground }]}>{option.description}</Text>
    </Pressable>)}
  </View>;
}

export function HomeInventoryChoice({ label, selected, onPress, disabled = false }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean }) {
  const colors = useTheme();
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: selected, disabled }}
    disabled={disabled} onPress={onPress} style={[styles.item, { borderBottomColor: colors.border, opacity: disabled ? 0.42 : 1 }]}>
    <Text style={[styles.itemLabel, { color: colors.foreground }]}>{label}</Text>
    <View style={[styles.check, { backgroundColor: selected ? colors.action : colors.background, borderColor: selected ? colors.action : colors.mutedForeground }]}>
      {selected && <Feather name="check" size={16} color={colors.actionForeground} />}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  types: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  type: { flexBasis: "45%", flexGrow: 1, minWidth: 120, padding: 16, minHeight: 138, borderWidth: 1, borderRadius: 6, gap: 10 },
  typeHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  typeLabel: { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 20, lineHeight: 24 },
  description: { fontFamily: "Inter_400Regular", includeFontPadding: false, fontSize: 15, lineHeight: 19 },
  item: { minHeight: 60, paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  itemLabel: { flex: 1, fontFamily: "Inter_500Medium", includeFontPadding: false, fontSize: 19, lineHeight: 24 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
