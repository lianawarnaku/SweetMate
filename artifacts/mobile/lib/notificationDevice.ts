import type { NotificationPermissionsStatus } from "expo-notifications";
import { notificationPreferences } from "./notificationPreferences";
export function onNotificationPermissionChange(_fn: () => void) {
  return () => {};
}
export async function checkNotificationPermission(): Promise<
  NotificationPermissionsStatus | undefined
> {
  notificationPreferences.setPermission("unavailable");
  return undefined;
}
export async function enableNotifications() {}
export async function openNotificationSettings() {}

export function refreshNotificationRegistration() {}
