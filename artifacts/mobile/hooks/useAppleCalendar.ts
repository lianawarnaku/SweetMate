import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { AppleCalendarStore, type AppleCalendarAdapter } from '@/lib/appleCalendar';

const adapter: AppleCalendarAdapter = {
  supported: Platform.OS === 'ios',
  permission: async request => {
    const calendar = await import('expo-calendar/legacy');
    const current = await calendar.getCalendarPermissionsAsync();
    const permission = request && !current.granted && current.canAskAgain ? await calendar.requestCalendarPermissionsAsync() : current;
    return { granted: permission.granted, canAskAgain: permission.canAskAgain };
  },
  calendars: async () => {
    const calendar = await import('expo-calendar/legacy');
    return (await calendar.getCalendarsAsync(calendar.EntityTypes.EVENT)).map(row => ({ id: row.id, title: row.title, account: row.source?.name || 'On this device' }));
  },
  events: async (ids,start,end) => (await import('expo-calendar/legacy')).getEventsAsync(ids,start,end),
};
const stores = new Map<string, AppleCalendarStore>();
export function useAppleCalendar(userId: string | null, householdId: string | null) {
  const scope = userId && householdId ? `${userId}:${householdId}` : '';
  const store = useMemo(() => {
    if (!scope) return new AppleCalendarStore('', '', { ...adapter, supported: false }, AsyncStorage);
    let existing = stores.get(scope);
    if (!existing) { existing = new AppleCalendarStore(userId!, scope, adapter, AsyncStorage); stores.set(scope, existing); }
    return existing;
  }, [scope, userId]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => {
    let active = true;
    void store.initialize().then(() => { if (active) void store.refresh(); });
    const subscription = AppState.addEventListener('change', status => { if (active && status === 'active') void store.refresh(); });
    const timer = setInterval(() => { if (active && AppState.currentState === 'active') void store.refresh(); }, 60_000);
    return () => { active = false; subscription.remove(); clearInterval(timer); };
  }, [store]);
  return { ...snapshot, supported: Boolean(scope && adapter.supported), connect: store.connect, configure: store.configure, disconnect: store.disconnect, refresh: store.refresh, complete: store.complete };
}
