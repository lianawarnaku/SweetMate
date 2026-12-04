export type OutstandingItem = {
  kind: "expense" | "borrow";
  id: string;
  household_id: string;
  title: string;
  role: "owner" | "recipient";
  other_user: string | null;
  age_days: number;
  overdue_days: number | null;
  amount_cents: number | null;
  snoozed_until: string | null;
};
export type OutstandingSettings = {
  expenses: boolean;
  borrowing: boolean;
  timezone: string;
  eligible_after: string;
};
export function outstandingDescription(
  item: OutstandingItem,
  people: Array<{ id: string; name: string }>,
) {
  if (item.kind === "borrow")
    return item.overdue_days !== null
      ? `Return date was ${item.overdue_days} days ago`
      : `Borrowed ${item.age_days} days ago`;
  const amount = `$${((item.amount_cents ?? 0) / 100).toFixed(2)}`;
  const payer = people.find((p) => p.id === item.other_user)?.name;
  return item.role === "owner"
    ? `Still owed ${amount}`
    : `You owe${payer ? ` ${payer}` : ""} ${amount}`;
}
export function reminderSnoozed(item: OutstandingItem, now = Date.now()) {
  return Boolean(item.snoozed_until && Date.parse(item.snoozed_until) > now);
}
