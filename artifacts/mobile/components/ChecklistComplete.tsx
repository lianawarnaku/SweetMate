import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** A quiet, monochrome finish; no confetti or repeating motion. */
export function ChecklistComplete() {
  const colors = useTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    progress.value = reduceMotion ? 1 : 0;
    if (!reduceMotion) progress.value = withTiming(1, { duration: 850, easing: Easing.inOut(Easing.cubic) });
    return () => cancelAnimation(progress);
  }, [progress, reduceMotion]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: 120 * (1 - progress.value) }));
  return <View style={styles.container} accessibilityLiveRegion="polite" accessible
    accessibilityLabel="Congrats! You’ve checked everything off your list.">
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={128} height={128} viewBox="0 0 128 128">
        <AnimatedPath d="M28 63 L51 86 L101 34" fill="none" stroke={colors.mutedForeground}
          strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="120 120" animatedProps={animatedProps} />
      </Svg>
    </View>
    <Text style={[styles.title, { color: colors.mutedForeground }]}>Everything checked off</Text>
    <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>Congrats! You’ve completed everything on your list.</Text>
  </View>;
}
const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", paddingVertical: 36, paddingHorizontal: 24, gap: 8 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 22, textAlign: "center", includeFontPadding: false },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 16, lineHeight: 22, textAlign: "center", includeFontPadding: false },
});
