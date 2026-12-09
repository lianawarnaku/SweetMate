import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { useAppContext } from "@/context/AppContext";
import { mySweetWidgetTimeline } from "@/lib/mySweetWidget";
import { File } from "expo-file-system";
import { widgetRoofImages } from "@/lib/widgetRoofImages";

/** Counts only cross the app-group boundary; no titles or OAuth credentials. */
export function MySweetWidgetSync({ userId }: { userId: string | null }) {
  const { chores, currentUserId, householdId, householdTimezone, householdLoading, personalSchedule } = useAppContext();
  const lastSnapshot = useRef('');
  useEffect(() => {
    if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return;
    const widget = require('../widgets/MySweetProgress').default as typeof import('../widgets/MySweetProgress').default;
    const { widgetsDirectory } = require('expo-widgets') as typeof import('expo-widgets');
    if (!widgetsDirectory) return;
    const whiteRoof = new File(widgetsDirectory, 'my-sweet-roof-rounded-white-v1.png');
    const darkRoof = new File(widgetsDirectory, 'my-sweet-roof-rounded-dark-v1.png');
    if (!whiteRoof.exists) whiteRoof.write(widgetRoofImages.white, {encoding: 'base64'});
    if (!darkRoof.exists) darkRoof.write(widgetRoofImages.dark, {encoding: 'base64'});
    const update = (force = false) => {
      const source = {
        chores, items: personalSchedule.items, userId: currentUserId, householdId,
        timezone: householdTimezone, agendaTimezone: personalSchedule.prefs?.timezone ?? householdTimezone,
        calendarEnabled: personalSchedule.prefs?.enabled === true,
        ready: Boolean(userId && currentUserId === userId && !householdLoading && personalSchedule.ready && personalSchedule.personalTasks.ready && personalSchedule.appleCalendar.ready && !personalSchedule.error && !personalSchedule.personalTasks.error),
      };
      const signature = JSON.stringify(source);
      if (!force && signature === lastSnapshot.current) return;
      widget.updateTimeline(mySweetWidgetTimeline(source).map(entry => ({...entry, props: {
        ...entry.props, roofWhiteURI: whiteRoof.uri, roofDarkURI: darkRoof.uri,
      }})));
      lastSnapshot.current = signature;
    };
    update();
    const subscription = AppState.addEventListener('change', status => { if (status === 'active') update(true); });
    return () => subscription.remove();
  }, [userId, chores, currentUserId, householdId, householdTimezone, householdLoading, personalSchedule.items, personalSchedule.ready, personalSchedule.error, personalSchedule.personalTasks.ready, personalSchedule.personalTasks.error, personalSchedule.prefs, personalSchedule.appleCalendar.ready]);
  return null;
}
