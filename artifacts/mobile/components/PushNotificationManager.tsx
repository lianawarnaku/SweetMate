import { OutstandingReminderManager } from "./OutstandingReminderManager";
import { WeeklyChoreReminders } from "./WeeklyChoreReminders";
import { useEffect } from "react";
import { notificationPreferences } from "@/lib/notificationPreferences";
/** Web keeps in-app nudges, without asking for device push permission. */
export function PushNotificationManager({ userId }: { userId: string | null; promptReady?: boolean }) {
 useEffect(() => { void notificationPreferences.setUser(userId).then(() => notificationPreferences.setPermission("unavailable")); }, [userId]);
 return <><OutstandingReminderManager userId={userId}/><WeeklyChoreReminders/></>;
}
