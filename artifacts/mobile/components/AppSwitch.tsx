import React from "react";
import { Platform, Switch, type SwitchProps } from "react-native";
import { useTheme } from "@/constants/colors";

/** Selected-accent switches across settings, privacy and borrowing. */
export function AppSwitch(props: SwitchProps) {
  const colors = useTheme();
  return (
    <Switch
      {...props}
      {...(Platform.OS === "web" ? { activeThumbColor: colors.foreground } : {})}
      trackColor={{ false: colors.border, true: colors.action }}
      thumbColor={colors.foreground}
      ios_backgroundColor={colors.border}
    />
  );
}
