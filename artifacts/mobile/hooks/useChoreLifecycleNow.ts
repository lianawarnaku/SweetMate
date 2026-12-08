import { householdDateKey, householdDueDate } from "@/lib/choreTimezone";
import { advanceScheduledDate } from "@/lib/choreSchedule";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import type { Chore } from "@/context/AppContext";
import {
  completedRetentionBoundary,
  incompleteArchiveBoundary,
} from "@/lib/choreLifecycle";
import { choreNow } from "@/lib/choreClock";

export function useChoreLifecycleNow(chores: Chore[], timezone?: string, refreshKey?: number): Date {
  const [now, setNow] = useState(choreNow);

  // Tabs stay mounted. Recompute on focus and changed snapshots as well as
  // timers, including a deadline passed while backgrounded or reconciling.
  useEffect(() => { setNow(choreNow()); }, [chores, timezone, refreshKey]);

  useEffect(() => {
    const current = choreNow();
    const nextMidnight = timezone
      ? new Date(householdDueDate(advanceScheduledDate(householdDateKey(current, timezone), "daily"), 0, timezone))
      : new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
    const nextLifecycleBoundary = chores.reduce<number | null>((nearest, chore) => {
      const boundaries = [
        completedRetentionBoundary(chore)?.getTime(),
        incompleteArchiveBoundary(chore)?.getTime(),
      ];
      return boundaries.reduce<number | null>((candidate, boundary) => {
        if (!boundary || boundary <= current.getTime()) return candidate;
        return candidate === null || boundary < candidate ? boundary : candidate;
      }, nearest);
    }, null);
    const nextRefresh = Math.min(
      nextMidnight.getTime(),
      nextLifecycleBoundary ?? Number.POSITIVE_INFINITY,
    );
    const timer = setTimeout(
      () => setNow(choreNow()),
      Math.max(1, nextRefresh - current.getTime() + 25),
    );
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setNow(choreNow());
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [chores, now, timezone]);

  return now;
}
