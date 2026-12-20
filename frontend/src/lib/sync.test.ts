import { describe, expect, it } from "vitest";
import { keepIdentifiedTransactions } from "./sync";
import type { Transaction } from "./types";

function tx(ref: string, raw: Record<string, unknown>): Transaction {
  return {
    id: `acc::${ref}`,
    accountUid: "acc",
    entryReference: ref,
    bookingDate: "2026-12-01",
    transactionDate: "2026-12-01",
    amount: -100,
    currency: "NOK",
    creditDebit: "DBIT",
    description: "Butikk",
    status: "BOOK",
    excludeFromCalculations: false,
    raw,
  } as Transaction;
}

describe("keepIdentifiedTransactions", () => {
  it("drops entries without transaction_id when the bank sends it for others", () => {
    const withId = tx("a", { transaction_id: "t1" });
    const without = tx("b", { entry_reference: "b" });
    const blank = tx("c", { transaction_id: "" });
    expect(keepIdentifiedTransactions([withId, without, blank])).toEqual([withId]);
  });

  it("keeps everything when the bank never sends transaction_id", () => {
    const txns = [tx("a", { entry_reference: "a" }), tx("b", { entry_reference: "b" })];
    expect(keepIdentifiedTransactions(txns)).toEqual(txns);
  });

  it("handles an empty batch", () => {
    expect(keepIdentifiedTransactions([])).toEqual([]);
  });
});
