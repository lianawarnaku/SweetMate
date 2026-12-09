import assert from "node:assert/strict";
import { orderExpenseCards, expenseResolved, expenseInHistory, expenseMatchesFilter, expensePersonalLabel, projectExpenseBalances } from "./expensePresentation.ts";
import type { ExpenseBalanceFields } from "./expensePolicy.ts";

const expense: ExpenseBalanceFields = {
  paidBy: "payer", allocations: [
    { participantId: "payer", amountCents: 300 },
    { participantId: "a", amountCents: 601 },
    { participantId: "b", amountCents: 200 },
  ], splits: { payer: 3, a: 1000000, b: 2 }, repaymentCents: { a: 200, b: 200 }, settled: false,
};
assert.equal(expensePersonalLabel(expense, "payer"), "Owed $4.01");
assert.equal(expensePersonalLabel(expense, "a"), "You owe $4.01");
assert.equal(expensePersonalLabel(expense, "b"), "Your share paid");
assert.equal(expensePersonalLabel(expense, "unrelated"), "Household total");
assert.equal(expensePersonalLabel({ ...expense, settled: true }, "a"), "Settled", "manual settlement does not claim that the user paid their share");
assert.equal(expensePersonalLabel({ ...expense, settled: true }, "payer"), "Settled");
assert.equal(expensePersonalLabel({ ...expense, voidedAt: "2026-11-08T12:00:00Z" }, "a"), "Voided");
assert.equal(expensePersonalLabel({ paidBy: "payer", splits: { payer: 10 } }, "payer"), "No repayment due");
assert.equal(expensePersonalLabel({ paidBy: "payer", splits: { a: 0.01 }, repaymentCents: {} }, "a"), "You owe $0.01", "personal labels retain a one-cent remainder");

for (const member of ["payer", "a", "b", "unrelated"]) {
  assert.equal(expenseMatchesFilter(expense, member, "all"), true);
  assert.equal(expenseMatchesFilter(expense, member, "owe"), member === "a");
  assert.equal(expenseMatchesFilter(expense, member, "owed"), member === "payer");
  assert.equal(expenseMatchesFilter({ ...expense, settled: true }, member, "owe"), false);
  assert.equal(expenseMatchesFilter({ ...expense, settled: true }, member, "owed"), false);
  const voided = { ...expense, voidedAt: "2026-11-08T12:00:00Z" };
  assert.equal(expenseMatchesFilter(voided, member, "all"), true, "voided records stay accessible in history");
  assert.equal(expenseMatchesFilter(voided, member, "owe"), false);
  assert.equal(expenseMatchesFilter(voided, member, "owed"), false);
}
assert.equal(projectExpenseBalances([], "a", false), null, "initial loading must never display a false zero balance");
assert.equal(projectExpenseBalances([expense], "a", false), null, "unconfirmed cached data does not establish a current balance");
assert.deepEqual(projectExpenseBalances([], "a", true), { owedCents: 0, owingCents: 0, netCents: 0, hasOutstandingDebts: false });
assert.deepEqual(projectExpenseBalances([expense], "a", true), { owedCents: 0, owingCents: 401, netCents: -401, hasOutstandingDebts: true });
console.log("expense personal labels, outstanding filters and loading projection tests passed");

// Categories describe an expense; each participates in the same cent-based ledger.
for (const category of ["other", "groceries", "utilities", "rent", "entertainment"]) {
  const categorized = { ...expense, category };
  const payer = projectExpenseBalances([categorized], "payer", true)!;
  const receiver = projectExpenseBalances([categorized], "a", true)!;
  assert.equal(payer.owedCents, receiver.owingCents, `${category}: both sides must agree on the remaining debt`);
  assert(payer.owedCents > 0, `${category}: the remaining share must count in totals`);
  assert.equal(expenseMatchesFilter(categorized, "payer", "owed"), true);
  assert.equal(expenseMatchesFilter(categorized, "a", "owe"), true);
  assert.equal(projectExpenseBalances([{ ...categorized, settled: true }], "a", true)!.owingCents, 0);
  assert.equal(projectExpenseBalances([{ ...categorized, voidedAt: "2026-12-01T12:00:00Z" }], "payer", true)!.owedCents, 0);
}
const other = { paidBy: "payer", category: "other", allocations: [{ participantId: "receiver", amountCents: 1250 }], repaymentCents: { receiver: 250 } };
assert.equal(projectExpenseBalances([other], "payer", true)!.owedCents, 1000);
assert.equal(projectExpenseBalances([other], "receiver", true)!.owingCents, 1000, "Other includes only the unpaid share after a partial repayment");
console.log("Other and every expense category contribute to matching payer/recipient balances");
const outsidePayer={paidBy:"outside-sam",guestPeople:{"outside-sam":"Sam"},allocations:[{participantId:"frank",amountCents:1000}],repaymentCents:{frank:250}};
assert.equal(projectExpenseBalances([outsidePayer],"frank",true)!.owingCents,750);
const outsideDebtor={paidBy:"frank",guestPeople:{"outside-sam":"Sam"},allocations:[{participantId:"frank",amountCents:500},{participantId:"outside-sam",amountCents:1000}],repaymentCents:{"outside-sam":250}};
assert.equal(projectExpenseBalances([outsideDebtor],"frank",true)!.owedCents,750);
assert.equal(expenseMatchesFilter(outsideDebtor,"frank","owed"),true);
console.log("Named outside payers and debtors contribute their remaining cents to the correct member totals");

// History follows the whole household's remaining cents, including legacy and guest shares.
const shared = { paidBy: "payer", allocations: [{participantId:"a",amountCents:2400},{participantId:"b",amountCents:2400}], repaymentCents:{a:2400,b:2400}, settled:false };
assert.equal(expenseResolved(shared),true,"fully paid shares enter history without a settled flag or resolution date");
assert.equal(expenseResolved({...shared,repaymentCents:{a:2400,b:2399}}),false,"one remaining cent keeps an expense active");
assert.equal(expenseResolved({...shared,repaymentCents:{a:2400,b:0}}),false,"paying your own share cannot hide somebody else's debt");
assert.equal(expenseResolved({...shared,repaymentCents:{a:0,b:0}}),false,"reversing a repayment returns an expense to the active list");
assert.equal(expenseResolved({paidBy:"payer",splits:{a:24,b:24},paidBack:{a:true,b:true}}),true,"legacy paid-back flags remain supported");
assert.equal(expenseResolved({paidBy:"payer",allocations:[{participantId:"outside-person",amountCents:2400}],repaymentCents:{"outside-person":2300}}),false,"outside people's remaining shares count");
assert.equal(expenseResolved({...shared,settled:true,repaymentCents:{a:0,b:0}}),true,"manual settlements also enter history immediately");
assert.equal(expenseResolved({paidBy:"payer",splits:{payer:24}}),true,"a payer-only expense has no repayment due");
assert.equal(expenseResolved({paidBy:"payer"}),false,"missing allocation data does not imply everyone paid");
console.log("Financial expense resolution: full payment, partial payment, cents, reversal, legacy, outside participants and manual settlement passed");

const completed = { ...shared, settled: true, resolvedAt: '2026-12-01T12:00:00Z' };
assert.equal(expenseInHistory(completed, new Date('2026-12-01T12:00:00Z')), false, 'a newly completed IOU keeps its full card');
assert.equal(expenseInHistory(completed, new Date('2026-12-08T11:59:59.999Z')), false, 'full cards remain for the previous seven-day period');
assert.equal(expenseInHistory(completed, new Date('2026-12-08T12:00:00Z')), true, 'the exact boundary moves the card to History');
assert.equal(expenseInHistory({ ...completed, settled: false, repaymentCents: { a: 0, b: 0 } }, new Date('2026-12-09T12:00:00Z')), false, 'reopened debt returns to the full card regardless of an old timestamp');
assert.equal(expenseInHistory({ ...completed, resolvedAt: undefined }, new Date('2030-01-01T00:00:00Z')), false, 'missing timestamps never fabricate a retention date');
assert.equal(expenseInHistory({ ...completed, voidedAt: '2026-12-01T12:00:00Z' }, new Date('2026-12-01T12:00:00Z')), true, 'voided records stay in recoverable History immediately');
console.log('Full completed IOU cards retain their previous seven-day display, without changing financial resolution.');

const sortedCards = [
  { ...completed, id: 'completed-first' },
  { ...shared, id: 'partial', repaymentCents: { a: 2400, b: 1 } },
  { ...shared, id: 'paid-without-flag' },
  { ...shared, id: 'unpaid', repaymentCents: { a: 0, b: 0 } },
];
assert.deepEqual(orderExpenseCards(sortedCards).map(card => card.id), ['partial', 'unpaid', 'completed-first', 'paid-without-flag'], 'unpaid cards precede completed cards and each group keeps its current order');
assert.equal(sortedCards[0].id, 'completed-first', 'presentation sorting cannot mutate saved expenses');
assert.equal(orderExpenseCards([{ ...completed, id: 'reopened', settled: false, repaymentCents: { a: 0, b: 0 } }, ...sortedCards])[0].id, 'reopened', 'reopened IOUs return above completed cards');
