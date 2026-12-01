export const SETTINGS_DRAWER_SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "household", label: "Household" },
  { id: "planning", label: "Household Preferences" },
  { id: "notifications", label: "Notifications" },
  { id: "preferences", label: "App Preferences" },
  { id: "privacy", label: "Privacy & Diagnostics" },
  { id: "help", label: "Help" },
  { id: "account", label: "Account" },
] as const;
export type SettingsSectionId = typeof SETTINGS_DRAWER_SECTIONS[number]["id"];
export function isSettingsSection(value: unknown): value is SettingsSectionId {
  return SETTINGS_DRAWER_SECTIONS.some(section => section.id === value);
}
export function shouldCaptureSettingsSwipe(open: boolean, x: number, dx: number, dy: number, touches: number) {
  return touches === 1 && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.6 &&
    (open ? dx < 0 : x <= 24 && dx > 0);
}
export function settleSettingsSwipe(start: number, dx: number, velocity: number, width: number) {
  if (Math.abs(velocity) > 0.45) return velocity > 0;
  return start + dx / Math.max(1, width) > 0.35;
}
