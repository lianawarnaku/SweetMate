import { isHistoricalResolution } from "./resolutionHistory.ts";
import {
  expenseOutstandingCents, expensePaidCents, expenseShareCents,
  type ExpenseBalanceFields,
} from "./expensePolicy.ts";
import { summarizeMemberIous, type SummaryExpense } from "./iouSummary.ts";

export type ExpenseFilter = "all" | "owe" | "owed";

function participantIds(expense: ExpenseBalanceFields): string[] {
  return [...new Set(expense.allocations != null
    ? expense.allocations.map((allocation) => allocation.participantId)
    : Object.keys(expense.splits ?? {}))];
}

export function expenseMatchesFilter(expense: ExpenseBalanceFields, memberId: string, filter: ExpenseFilter): boolean {
  // Voided records remain accessible in household history, never in debt filters.
  if (filter === "all") return true;
  if (filter === "owe") return expenseOutstandingCents(expense, memberId) > 0;
  return expense.paidBy === memberId && participantIds(expense).some((id) => expenseOutstandingCents(expense, id) > 0);
}

/** Financial resolution stays independent of the display/history grace period. */
export function expenseResolved(expense: ExpenseBalanceFields): boolean {
  if (expense.voidedAt || expense.settled) return true;
  const participants = participantIds(expense);
  return participants.length > 0 && participants.every((id) => expenseOutstandingCents(expense, id) === 0);
}

/** Stable ordering: outstanding household IOUs first, resolved full cards last. */
export function orderExpenseCards<T extends ExpenseBalanceFields>(expenses: readonly T[]): T[] {
  return [...expenses].sort((left, right) => Number(expenseResolved(left)) - Number(expenseResolved(right)));
}

/** Keep the existing full card for seven days after resolution. Legacy records
 * without a reliable resolution time stay visible rather than inventing a date. */
export function expenseInHistory(expense: ExpenseBalanceFields & { resolvedAt?: string | null }, now = new Date()): boolean {
  return Boolean(expense.voidedAt) || (expenseResolved(expense) && isHistoricalResolution(expense.resolvedAt ?? undefined, now));
}

export function expensePersonalLabel(expense: ExpenseBalanceFields, memberId: string): string {
  if (expense.voidedAt) return "Voided";
  if (expense.paidBy === memberId) {
    const owedCents = participantIds(expense).reduce((sum, id) => sum + expenseOutstandingCents(expense, id), 0);
    if (owedCents > 0) return `Owed $${(owedCents / 100).toFixed(2)}`;
    return expense.settled ? "Settled" : "No repayment due";
  }
  const shareCents = expenseShareCents(expense, memberId);
  if (shareCents <= 0) return "Household total";
  const outstandingCents = expenseOutstandingCents(expense, memberId);
  if (outstandingCents > 0) return `You owe $${(outstandingCents / 100).toFixed(2)}`;
  return expensePaidCents(expense, memberId) >= shareCents ? "Your share paid" : "Settled";
}

/** Unloaded/failed initial data must never assert that somebody owes $0. */
export function projectExpenseBalances(expenses: readonly SummaryExpense[], memberId: string, ready: boolean) {
  return ready ? summarizeMemberIous(expenses, memberId) : null;
}
