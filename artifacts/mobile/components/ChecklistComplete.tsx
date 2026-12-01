import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/constants/colors";

/** Static completion copy; the celebration overlay supplies confetti. */
export function ChecklistComplete() {
  const colors = useTheme();
  return <View style={styles.container} accessibilityLiveRegion="polite" accessible
    accessibilityLabel="Congrats! You’ve checked everything off your list.">
    <Text style={[styles.title, { color: colors.mutedForeground }]}>Everything checked off</Text>
    <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>Congrats! You’ve completed everything on your list.</Text>
  </View>;
}
const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", paddingVertical: 36, paddingHorizontal: 24, gap: 8 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 22, textAlign: "center", includeFontPadding: false },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 16, lineHeight: 22, textAlign: "center", includeFontPadding: false },
});
