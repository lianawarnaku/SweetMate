import { AppSwitch } from "@/components/AppSwitch";
import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { colorSchemes, resolveThemeTokens, type ColorScheme } from "@/constants/colors";
import { LEADERBOARD_ENABLED } from "@/constants/featureAvailability";
import { useAppContext } from "@/context/AppContext";
import { availableAppTabs } from "@/lib/tabVisibility";
import { SmoothPressable } from "@/components/SmoothPressable";

const SCHEME_LABELS: Record<ColorScheme, string> = {
  mono: "Black & White",
  brown: "Brown",
  pinkWhite: "Pink",
  blueWhite: "Navy",
};

export function UserPreferencesPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const {
    colorScheme,
    setColorScheme,
    pointsEnabled,
    setPointsEnabled,
    plantEnabled,
    setPlantEnabled,
    hiddenTabs,
    setTabHidden,
    roommateActivityEnabled,
    setRoommateActivityEnabled,
  } = useAppContext();
  // This requested light card needs dark text and controls in every app accent.
  const colors = resolveThemeTokens("light", colorScheme);
  const switchColors = { trackColor: { false: "#8E8E93", true: colors.action }, thumbColor: "#FFFFFF", ios_backgroundColor: "#8E8E93" };

  return (
    <View style={[styles.card, { backgroundColor: colors.inviteCardSurface, borderColor: colors.border }, embedded && styles.embedded]}>
      <Text style={[styles.title, { color: colors.foreground }, embedded && styles.embeddedTitle]}>App appearance</Text>
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Accent</Text>
      <View style={embedded ? styles.schemeList : styles.schemeGrid}>
        {(Object.keys(colorSchemes) as ColorScheme[]).map((scheme) => {
          const palette = resolveThemeTokens("dark", scheme);
          const active = colorScheme === scheme;
          return (
            <SmoothPressable
              key={scheme}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              aria-checked={active}
              onPress={() => setColorScheme(scheme)}
              containerStyle={embedded ? styles.schemeListSlot : styles.schemeOptionSlot}
              style={[
                styles.schemeOption,
                {
                  borderColor: active ? colors.primary : colors.border,
                  backgroundColor: embedded ? "transparent" : colors.background,
                },
                embedded && styles.schemeListOption,
              ]}
            >
              <View
                style={[
                  styles.schemeSwatch,
                  { backgroundColor: palette.background, borderColor: palette.border },
                ]}
              >
                <View style={[styles.schemeSwatchPrimary, { backgroundColor: palette.action }]} />
              </View>
              <Text style={[styles.schemeLabel, { color: colors.foreground }]}>
                {SCHEME_LABELS[scheme]}
              </Text>
              {active && <Feather name="check-circle" size={18} color={colors.primary} />}
            </SmoothPressable>
          );
        })}
      </View>
      {!embedded && (
      <View style={[styles.preferenceRow, { borderTopColor: colors.border }]}>
        <Text style={[styles.preferenceLabel, { color: colors.foreground }]}>
          Show Roommate Activity
        </Text>
        <AppSwitch
          {...switchColors}
          value={roommateActivityEnabled}
          onValueChange={setRoommateActivityEnabled}
        />
      </View>
      )}
      {LEADERBOARD_ENABLED && (
        <View style={[styles.preferenceRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.preferenceLabel, { color: colors.foreground }]}>
            Show points & leaderboard
          </Text>
          <AppSwitch
          {...switchColors}
            value={pointsEnabled}
            onValueChange={setPointsEnabled}
          />
        </View>
      )}
      {!embedded && (
      <View style={[styles.preferenceRow, { borderTopColor: colors.border }]}>
        <Text style={[styles.preferenceLabel, { color: colors.foreground }]}>
          Show House Monitor
        </Text>
        <AppSwitch
          {...switchColors}
          value={plantEnabled}
          onValueChange={setPlantEnabled}
        />
      </View>
      )}
      {availableAppTabs(pointsEnabled).filter((tab) => hiddenTabs.includes(tab.id)).map((tab) => (
        <SmoothPressable
          key={tab.id}
          accessibilityRole="checkbox"
          accessibilityLabel={`${tab.label} hidden`}
          accessibilityState={{ checked: true }}
          aria-checked={true}
          accessibilityHint={`Uncheck to restore the ${tab.label} tab`}
          onPress={() => setTabHidden(tab.id, false)}
          style={[styles.preferenceRow, { borderTopColor: colors.border }]}
        >
          <Text style={[styles.preferenceLabel, { color: colors.foreground }]}>
            {tab.label} hidden
          </Text>
          <Feather name="check-square" size={23} color={colors.foreground} />
        </SmoothPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  embedded: { marginHorizontal: 0, borderWidth: 0, borderRadius: 22, padding: 18 },
  embeddedTitle: { fontSize: 14 },
  schemeList: { gap: 0 },
  schemeListSlot: { width: "100%" },
  schemeListOption: { minHeight: 46, width: "100%", borderWidth: 0, borderRadius: 0, paddingHorizontal: 0 },
  card: {
    marginHorizontal: 20,
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    gap: 14,
  },
  title: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 18 },
  sectionLabel: { fontFamily: "Inter_700Bold", includeFontPadding: false, fontSize: 12, letterSpacing: 1, textTransform: "uppercase" },
  schemeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  schemeOptionSlot: { width: "48%" },
  schemeOption: {
    width: "100%",
    minHeight: 62,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  schemeSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  schemeSwatchPrimary: { width: 17, height: 17, borderRadius: 9 },
  schemeLabel: { flex: 1, fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 12 },
  preferenceRow: {
    minHeight: 58,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
    paddingTop: 10,
  },
  preferenceLabel: {
    flex: 1,
    fontFamily: "Inter_600SemiBold", includeFontPadding: false,
    fontSize: 14,
    paddingRight: 12,
  },
});
