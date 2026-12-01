/** Solid neutral chips shared by setup and chore-chart choices. */
export const setupChipShape = { minHeight: 44, borderRadius: 6, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 } as const;
export const setupChipText = { fontFamily: "Inter_600SemiBold", includeFontPadding: false, fontSize: 14, lineHeight: 19, letterSpacing: 0.35, textTransform: "uppercase", flexShrink: 1 } as const;
export function setupChipColors(colors: { mode: string; primary: string; foreground: string }, selected = false) {
  const dark = colors.mode === "dark";
  return { backgroundColor: dark ? selected ? "#363636" : "#242424" : selected ? "#D0D0D0" : "#E5E5E5", borderColor: selected ? colors.primary : dark ? "#444444" : "#C7C7C7" };
}
