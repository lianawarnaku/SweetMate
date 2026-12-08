import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { Chore } from "@/context/AppContext";
import { useChoreLifecycleNow } from "@/hooks/useChoreLifecycleNow";

/** Screen-only focus subscription; AppProvider also uses the navigation-free clock. */
export function useScreenChoreLifecycleNow(chores: Chore[], timezone?: string): Date {
  const [focusVersion, setFocusVersion] = useState(0);
  useFocusEffect(useCallback(() => { setFocusVersion(version => version + 1); }, []));
  return useChoreLifecycleNow(chores, timezone, focusVersion);
}
