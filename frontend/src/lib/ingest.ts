import { bbanKey, guessCategory } from "./autoCategorize";
import {
  getAccounts,
  getAllTransactions,
  tagTransferCategory,
  upsertTransactions,
  type Transaction,
} from "./data";
import { detectTransfers } from "./transfers";

/**
 * Brings new transactions from any source (bank sync, CSV, Spiir) into the store.
 *
 * A category set by the source is kept. Every other transaction is categorized as an
 * Internal transfer, else from creditor/bban history, else by rule. Writes merge with
 * existing transactions (same id or same soft key) and keep the user's edits. Finally,
 * uncategorized legs of every detected transfer pair are tagged.
 *
 * The transactions' accounts must be saved first: their bbans decide which
 * counterparties are the user's own.
 */
export async function ingestTransactions(
  incoming: Transaction[],
): Promise<{ insertedIds: string[] }> {
  if (incoming.length === 0) return { insertedIds: [] };

  const existing = await getAllTransactions();
  const ownBbans = new Set(
    (await getAccounts()).map((a) => a.bban).filter((b): b is string => !!b),
  );
  const creditorHistory = new Map<string, number>();
  const bbanHistory = new Map<string, number>();
  for (const t of existing) {
    if (t.categoryId === undefined) continue;
    if (t.creditorName) creditorHistory.set(t.creditorName, t.categoryId);
    const key = bbanKey(t, ownBbans);
    if (key) bbanHistory.set(key, t.categoryId);
  }

  // Detected over existing + incoming together, so a transfer whose two legs arrive in
  // the same call is recognized and takes priority over history and rules.
  const transferIds = detectTransfers([...existing, ...incoming]);
  const categorized = incoming.map((tx) => ({
    ...tx,
    categoryId:
      tx.categoryId ?? guessCategory(tx, creditorHistory, bbanHistory, transferIds, ownBbans),
  }));
  const insertedIds = await upsertTransactions(categorized);

  await tagTransferCategory(detectTransfers(await getAllTransactions()));
  return { insertedIds };
}
