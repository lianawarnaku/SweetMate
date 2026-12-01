import assert from "node:assert/strict";
import { expenseMatchesFilter, expensePersonalLabel, projectExpenseBalances } from "./expensePresentation.ts";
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
