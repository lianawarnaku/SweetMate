export const NUDGE_DISMISS_DISTANCE = 88;
export const NUDGE_DISMISS_VELOCITY = 700;

export type DisplayNudge = {
  id: string;
  toRoommateId: string;
  sentAt: string;
  dismissedAt?: string;
};

export function visibleNudges<T extends DisplayNudge>(
  nudges: readonly T[],
  recipientId: string,
): T[] {
  return nudges
    .filter(
      (nudge) =>
        nudge.toRoommateId === recipientId && nudge.dismissedAt === undefined,
    )
    .sort(
      (left, right) =>
        new Date(left.sentAt).getTime() - new Date(right.sentAt).getTime(),
    );
}

export function shouldDismissNudge(translationX: number, velocityX: number) {
  return (
    Math.abs(translationX) >= NUDGE_DISMISS_DISTANCE ||
    Math.abs(velocityX) >= NUDGE_DISMISS_VELOCITY
  );
}

/** Hold a currently shown toast through its seen acknowledgement, but don't
 * pop it again on the next launch or after its system notification was opened. */
export function nextNudgePopup<T extends DisplayNudge & { seen?: boolean }>(nudges: readonly T[], recipientId: string, currentId?: string, openedIds: readonly string[] = []): T | undefined {
 const available = visibleNudges(nudges, recipientId).filter(n => !openedIds.includes(n.id));
 return available.find(n => n.id === currentId) ?? available.find(n => !n.seen);
}
