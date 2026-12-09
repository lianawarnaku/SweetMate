type InboxAlert = { type: string; relatedEntityId?: string; readAt?: string; recipientId?: string };
type Completion = { id: string; completed: boolean };
/** Unknown chores are retained during loading; only known completions resolve an alert. */
export function removeCompletedOverdueAlerts<T extends InboxAlert>(alerts: T[], chores: readonly Completion[]): T[] {
  const completed = new Set(chores.filter(chore => chore.completed).map(chore => chore.id));
  const filtered = alerts.filter(alert => alert.type !== 'overdue-chore' || !alert.relatedEntityId || !completed.has(alert.relatedEntityId));
  return filtered.length === alerts.length ? alerts : filtered;
}
export function partitionAlertInbox<T extends InboxAlert>(alerts: T[], currentUserId: string, chores: readonly Completion[]) {
  const visible = removeCompletedOverdueAlerts(alerts, chores).filter(alert => !alert.recipientId || alert.recipientId === currentUserId);
  return { active: visible.filter(alert => !alert.readAt), archived: visible.filter(alert => Boolean(alert.readAt)) };
}
export function unreadNudge(nudge: { id: string; toRoommateId: string; seen: boolean }, currentUserId: string, alerts: readonly { id: string; readAt?: string }[]) {
  return nudge.toRoommateId === currentUserId && !nudge.seen && !alerts.find(alert => alert.id === `nudge:${nudge.id}`)?.readAt;
}
