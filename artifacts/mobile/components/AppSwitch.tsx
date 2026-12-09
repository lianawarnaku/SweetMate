import React from "react";
import { Platform, Switch, type SwitchProps } from "react-native";
import { useTheme } from "@/constants/colors";

/** Selected-accent switches across settings, privacy and borrowing. */
export function AppSwitch(props: SwitchProps) {
  const colors = useTheme();
  return (
    <Switch
      {...props}
      {...(Platform.OS === "web" ? { activeThumbColor: props.thumbColor ?? colors.foreground } : {})}
      trackColor={{ false: colors.border, true: colors.action, ...props.trackColor }}
      thumbColor={props.thumbColor ?? colors.foreground}
      ios_backgroundColor={props.ios_backgroundColor ?? colors.border}
    />
  );
}
