import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAccounts,
  clearTransactions,
  getAllTransactions,
  editTransactions,
  saveAccount,
  type Transaction,
} from "./data";
import { ingestTransactions } from "./ingest";

vi.mock("./backup", () => ({ scheduleAutosave: () => {} }));

const TRANSFER = 100;
const PHARMACY = 142;
const CANTEEN = 155;

function tx(accountUid: string, ref: string, fields: Partial<Transaction> = {}): Transaction {
  return {
    id: `${accountUid}::${ref}`,
    accountUid,
    entryReference: ref,
    bookingDate: "2026-12-01",
    transactionDate: "2026-12-01",
    amount: -100,
    currency: "NOK",
    creditDebit: "DBIT",
    description: "Butikk",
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
  await clearAccounts();
  await saveAccount({ uid: "a", bban: "11112222333", addedAt: 0, sources: [] });
  await saveAccount({ uid: "b", bban: "44445555666", addedAt: 0, sources: [] });
});

describe("ingestTransactions", () => {
  it("tags a new leg and the existing uncategorized leg on another account as a transfer", async () => {
    await ingestTransactions([tx("a", "out", { amount: -500, description: "Overføring" })]);
    expect((await stored("a::out"))?.categoryId).toBeUndefined();

    await ingestTransactions([
      tx("b", "in", { amount: 500, creditDebit: "CRDT", description: "Overføring" }),
    ]);

    expect((await stored("b::in"))?.categoryId).toBe(TRANSFER);
    expect((await stored("a::out"))?.categoryId).toBe(TRANSFER);
  });

  it("recognizes a transfer whose legs arrive in the same call", async () => {
    await ingestTransactions([
      tx("a", "out", { amount: -500, description: "Vitusapotek" }),
      tx("b", "in", { amount: 500, creditDebit: "CRDT" }),
    ]);
    expect((await stored("a::out"))?.categoryId).toBe(TRANSFER);
    expect((await stored("b::in"))?.categoryId).toBe(TRANSFER);
  });

  it("merges a soft-key match from another source and keeps the user's edits", async () => {
    await ingestTransactions([tx("a", "bank-1", { description: "COOP PRIX OSLO" })]);
    await editTransactions(["a::bank-1"], {
      categoryId: { value: CANTEEN },
      comment: { value: "lunsj" },
    });

    const { insertedIds } = await ingestTransactions([
      tx("a", "spiir-1", { description: "Coop Prix Oslo", categoryId: PHARMACY }),
    ]);

    const all = await getAllTransactions();
    expect(insertedIds).toEqual([]);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: "a::bank-1", categoryId: CANTEEN, comment: "lunsj" });
  });

  it("keeps a category set by the source over transfer detection, history and rules", async () => {
    await ingestTransactions([
      tx("a", "out", { amount: -500, description: "Vitusapotek", categoryId: CANTEEN }),
      tx("b", "in", { amount: 500, creditDebit: "CRDT" }),
    ]);
    expect((await stored("a::out"))?.categoryId).toBe(CANTEEN);
  });

  it("categorizes from creditor history, then bban history, then rules", async () => {
    await ingestTransactions([
      tx("a", "h1", { creditorName: "Ola Nordmann" }),
      tx("a", "h2", { to_bban: "99998888777", from_bban: "11112222333" }),
    ]);
    await editTransactions(["a::h1"], { categoryId: { value: CANTEEN } });
    await editTransactions(["a::h2"], { categoryId: { value: PHARMACY } });

    await ingestTransactions([
      tx("a", "n1", { creditorName: "Ola Nordmann", transactionDate: "2026-12-05" }),
      tx("a", "n2", {
        to_bban: "99998888777",
        from_bban: "11112222333",
        transactionDate: "2026-12-05",
      }),
      tx("a", "n3", { description: "Vitusapotek Storo", transactionDate: "2026-12-05" }),
    ]);

    expect((await stored("a::n1"))?.categoryId).toBe(CANTEEN);
    expect((await stored("a::n2"))?.categoryId).toBe(PHARMACY);
    expect((await stored("a::n3"))?.categoryId).toBe(PHARMACY);
  });

  it("re-ingesting a batch inserts nothing and keeps the user's categories", async () => {
    const batch = [tx("a", "1"), tx("a", "2", { amount: -200 })];
    expect((await ingestTransactions(batch)).insertedIds).toEqual(["a::1", "a::2"]);
    await editTransactions(["a::1"], { categoryId: { value: CANTEEN } });

    expect((await ingestTransactions(batch)).insertedIds).toEqual([]);
    expect(await getAllTransactions()).toHaveLength(2);
    expect((await stored("a::1"))?.categoryId).toBe(CANTEEN);
  });
});
