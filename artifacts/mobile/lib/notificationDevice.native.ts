import { Linking, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { notificationPreferences } from "./notificationPreferences";
const listeners = new Set<() => void>();
export function onNotificationPermissionChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export async function checkNotificationPermission() {
  if (Platform.OS !== "ios" || !Device.isDevice) {
    notificationPreferences.setPermission("unavailable");
    return;
  }
  const permission = await Notifications.getPermissionsAsync();
  notificationPreferences.setPermission(
    permission.ios?.status ===
      Notifications.IosAuthorizationStatus.PROVISIONAL ||
      (permission.granted &&
        permission.ios?.allowsAlert === false &&
        permission.ios?.allowsDisplayOnLockScreen === false)
      ? "quiet"
      : permission.granted
        ? "enabled"
        : permission.status === "undetermined"
          ? "not_requested"
          : "disabled",
  );
  return permission;
}
export async function enableNotifications() {
  if (Platform.OS !== "ios" || !Device.isDevice) return;
  const before = await checkNotificationPermission();
  if (before && !before.canAskAgain && !before.granted) {
    await Linking.openSettings();
    await notificationPreferences.save({
      prompt_seen: true,
      housemate_nudges: true,
      chores: true, expenses: true, quiet_enabled: false,
    });
    return;
  }
  await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: true },
  });
  await checkNotificationPermission();
  await notificationPreferences.save({
    prompt_seen: true,
    housemate_nudges: true,
    chores: true, expenses: true, quiet_enabled: false,
  });
  for (const fn of listeners) fn();
}
export async function openNotificationSettings() {
  await Linking.openSettings();
}

export function refreshNotificationRegistration() {
  for (const fn of listeners) fn();
}

/** Optional automatic reminders must not enable housemate nudges as a side effect. */
export async function requestSweetMateNotifications(): Promise<boolean> {
 if(Platform.OS!=='ios'||!Device.isDevice)return false;
 let permission=await Notifications.getPermissionsAsync();
 if(!permission.granted&&permission.ios?.status!==Notifications.IosAuthorizationStatus.PROVISIONAL){
  if(!permission.canAskAgain){await Linking.openSettings();return false;}
  permission=await Notifications.requestPermissionsAsync({ios:{allowAlert:true,allowSound:true,allowBadge:true}});
 }
 await checkNotificationPermission();
 return permission.granted||permission.ios?.status===Notifications.IosAuthorizationStatus.PROVISIONAL;
}
