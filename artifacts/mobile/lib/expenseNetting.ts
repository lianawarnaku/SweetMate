import { expenseOutstandingCents } from './expensePolicy.ts';
import type { Expense } from '../context/AppContext.ts';

export type NetObligation = { expenseId: string; debtorId: string; remainingCents: number };
export type ExpensePairBalance = {
  personId: string; owingCents: number; owedCents: number; netCents: number;
  obligations: NetObligation[];
};
/** Pairwise only: never reroute a debt through a third roommate. */
export function expensePairBalances(expenses: readonly Expense[], memberId: string): ExpensePairBalance[] {
  const pairs = new Map<string, ExpensePairBalance>();
  for (const expense of expenses) {
    if (expense.settled || expense.voidedAt) continue;
    const debtors = new Set(expense.allocations?.map(a => a.participantId) ?? Object.keys(expense.splits ?? {}));
    for (const debtorId of debtors) {
      if (debtorId === expense.paidBy || (debtorId !== memberId && expense.paidBy !== memberId)) continue;
      const remainingCents = expenseOutstandingCents(expense, debtorId);
      if (remainingCents <= 0) continue;
      const personId = debtorId === memberId ? expense.paidBy : debtorId;
      const pair = pairs.get(personId) ?? { personId, owingCents: 0, owedCents: 0, netCents: 0, obligations: [] };
      if (debtorId === memberId) pair.owingCents += remainingCents; else pair.owedCents += remainingCents;
      pair.netCents = pair.owedCents - pair.owingCents;
      pair.obligations.push({ expenseId: expense.id, debtorId, remainingCents });
      pairs.set(personId, pair);
    }
  }
  return [...pairs.values()].map(pair => ({ ...pair, obligations: pair.obligations.sort((a,b) => a.expenseId.localeCompare(b.expenseId) || a.debtorId.localeCompare(b.debtorId)) })).sort((a,b) => a.personId.localeCompare(b.personId));
}
