import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { choreNow } from '@/lib/choreClock';
import { householdDueDate, householdDateKey } from '@/lib/choreTimezone';
import { advanceScheduledDate } from '@/lib/choreSchedule';
import { scheduleArchiveBoundary, scheduleCompletionBoundary } from '@/lib/scheduleLifecycle';
import type { PersonalScheduleItem } from '@/lib/personalSchedule';
export function useScheduleLifecycleNow(items: readonly PersonalScheduleItem[], timezone: string) {
  const [now, setNow] = useState(choreNow);
  useEffect(() => { setNow(choreNow()); }, [items, timezone]);
  useEffect(() => {
    const update = () => setNow(choreNow()), current = choreNow();
    const midnight = Date.parse(householdDueDate(advanceScheduledDate(householdDateKey(current, timezone), 'daily'), 0, timezone));
    const boundaries = items.flatMap(item => [scheduleCompletionBoundary(item), scheduleArchiveBoundary(item, timezone)]).filter((value): value is Date => Boolean(value && +value > +current)).map(Number);
    const timer = setTimeout(update, Math.max(1, Math.min(2_147_483_647, Math.min(midnight, ...boundaries) - +current + 25)));
    const listener = AppState.addEventListener('change', state => { if (state === 'active') update(); });
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('focus', update);
    return () => { clearTimeout(timer); listener.remove(); if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('focus', update); };
  }, [items, timezone, now]);
  return now;
}
