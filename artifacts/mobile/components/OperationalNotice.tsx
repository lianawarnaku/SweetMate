import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { useAppContextSelector } from "@/context/AppContext";
import { saveFeedback } from "@/lib/saveFeedback";
import { SaveFeedbackNotice } from "@/components/SaveFeedbackNotice";

/** Register a live operational issue; unmounting a screen does not resolve it. */
export function OperationalNotice({ noticeKey, label, message, retry, pending = false, actionLabel = "Retry" }: {
  noticeKey: string; label: string; message: string | null | undefined; retry: () => Promise<unknown>; pending?: boolean; actionLabel?: "Retry" | "Review";
}) {
  const scope = useAppContextSelector(context => context.currentUserId && context.householdId ? `${context.currentUserId}:${context.householdId}` : "");
  const snapshot = useSyncExternalStore(saveFeedback.subscribe, saveFeedback.getSnapshot, saveFeedback.getSnapshot);
  const retryRef = useRef(retry); retryRef.current = retry;
  const key = `status:${noticeKey}`;
  useEffect(() => {
    if (!scope || snapshot.scope !== scope || (pending && !message)) return;
    saveFeedback.reportStatus(scope, key, label, message ?? null, () => retryRef.current(), actionLabel);
  }, [scope, snapshot.scope, key, label, message, pending, actionLabel]);
  return <SaveFeedbackNotice scope={scope} onlyKey={key} inline />;
}
