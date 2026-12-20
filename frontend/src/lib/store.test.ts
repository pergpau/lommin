import "fake-indexeddb/auto";
import { beforeEach, describe, it, expect } from "vitest";
import {
  clearTransactions,
  editTransactions,
  getAllTransactions,
  shouldTagAsTransfer,
  upsertTransactions,
} from "./store";
import { normalizeForMatch, type Transaction } from "./types";

describe("normalizeForMatch", () => {
  it("strips leading timestamp and normalizes whitespace", () => {
    expect(normalizeForMatch("06-20 18:14:45 2869 COOP PRIX HOYBRATEN OSLO NO")).toBe(
      "2869 coop prix hoybraten oslo no",
    );
  });

  it("collapses excessive whitespace", () => {
    expect(normalizeForMatch("2869 COOP PRIX HOYBRATEN  OSLO          NO")).toBe(
      "2869 coop prix hoybraten oslo no",
    );
  });

  it("pending and booked descriptions normalize to the same value", () => {
    const pending = normalizeForMatch("06-20 18:14:45 2869 COOP PRIX HOYBRATEN OSLO NO");
    const booked = normalizeForMatch("2869 COOP PRIX HOYBRATEN  OSLO          NO");
    expect(pending).toBe(booked);
  });

  it("handles empty string", () => {
    expect(normalizeForMatch("")).toBe("");
  });

  it("lowercases and trims", () => {
    expect(normalizeForMatch("  REMA 1000  ")).toBe("rema 1000");
  });
});

describe("shouldTagAsTransfer", () => {
  it("tags an uncategorized transaction", () => {
    expect(shouldTagAsTransfer(undefined)).toBe(true);
  });

  it("does not override an existing category", () => {
    expect(shouldTagAsTransfer(5)).toBe(false);
  });

  it("leaves an already-tagged transfer alone", () => {
    expect(shouldTagAsTransfer(100)).toBe(false);
  });
});

describe("editTransactions", () => {
  function tx(ref: string, fields: Partial<Transaction> = {}): Transaction {
    return {
      id: `a::${ref}`,
      accountUid: "a",
      entryReference: ref,
      bookingDate: "2026-12-01",
      transactionDate: "2026-12-01",
      amount: -100,
      currency: "NOK",
      description: `Butikk ${ref}`,
      status: "BOOK",
      excludeFromCalculations: false,
      raw: {},
      ...fields,
    };
  }

  async function stored(id: string): Promise<Transaction | undefined> {
    return (await getAllTransactions()).find((t) => t.id === id);
  }

  beforeEach(async () => {
    await clearTransactions();
    await upsertTransactions([
      tx("1", { categoryId: 142, comment: "gammel", labels: ["Ferie", "Hytta"] }),
      tx("2", { labels: ["Hytta"] }),
    ]);
  });

  it("changes only the fields in the edit", async () => {
    await editTransactions(["a::1"], { categoryId: { value: 155 } });
    expect(await stored("a::1")).toMatchObject({
      categoryId: 155,
      comment: "gammel",
      labels: ["Ferie", "Hytta"],
    });
  });

  it("clears a field given value undefined", async () => {
    await editTransactions(["a::1"], {
      categoryId: { value: undefined },
      customDate: { value: undefined },
    });
    expect((await stored("a::1"))?.categoryId).toBeUndefined();
  });

  it("stores a blank comment and an empty label list as absent", async () => {
    await editTransactions(["a::1"], { comment: { value: "" }, labels: { set: [] } });
    const t = await stored("a::1");
    expect(t?.labels).toBeUndefined();
    expect(t?.comment).toBeUndefined();
  });

  it("applies every field of a bulk edit to every transaction", async () => {
    await editTransactions(["a::1", "a::2"], {
      categoryId: { value: 155 },
      customDate: { value: "2026-11-30" },
      excludeFromCalculations: { value: true },
      comment: { value: "felles" },
      labels: { add: ["Jul"], remove: ["Hytta"] },
    });
    expect(await stored("a::1")).toMatchObject({
      categoryId: 155,
      customDate: "2026-11-30",
      excludeFromCalculations: true,
      comment: "felles",
      labels: ["Ferie", "Jul"],
    });
    expect(await stored("a::2")).toMatchObject({
      categoryId: 155,
      customDate: "2026-11-30",
      excludeFromCalculations: true,
      comment: "felles",
      labels: ["Jul"],
    });
  });

  it("ignores ids that are not stored", async () => {
    await editTransactions(["a::missing"], { categoryId: { value: 155 } });
    expect(await getAllTransactions()).toHaveLength(2);
  });
});
