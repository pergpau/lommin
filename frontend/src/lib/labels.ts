import type { Transaction } from "./types";

export const LABEL_MAX_LENGTH = 30;

const LOCALE = "nb";

/** Trims, collapses inner whitespace and cuts at LABEL_MAX_LENGTH. "" means invalid. */
export function normalizeLabel(s: string): string {
  return s.replace(/\s+/g, " ").trim().slice(0, LABEL_MAX_LENGTH).trim();
}

export function sameLabel(a: string, b: string): boolean {
  return a.toLocaleLowerCase(LOCALE) === b.toLocaleLowerCase(LOCALE);
}

/** Normalizes a raw list: drops empties and case-insensitive duplicates (first spelling wins). */
export function cleanLabels(labels: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of labels) {
    const label = normalizeLabel(raw);
    if (label && !out.some((t) => sameLabel(t, label))) out.push(label);
  }
  return out;
}

/** Unique labels across all transactions, sorted; first-seen spelling wins. */
export function collectLabels(transactions: readonly Transaction[]): string[] {
  return cleanLabels(transactions.flatMap((t) => t.labels ?? [])).sort((a, b) =>
    a.localeCompare(b, LOCALE, { sensitivity: "base" }),
  );
}

function canonical(label: string, known: readonly string[]): string {
  return known.find((k) => sameLabel(k, label)) ?? label;
}

/** Adds a label, reusing the spelling of a known label. No-op for empty or duplicate labels. */
export function withLabel(
  labels: readonly string[],
  raw: string,
  known: readonly string[] = [],
): string[] {
  const label = normalizeLabel(raw);
  if (!label || labels.some((t) => sameLabel(t, label))) return [...labels];
  return [...labels, canonical(label, known)];
}

/** Renames the label at index. Empty removes it; a clash with another label merges into that one. */
export function renameLabel(
  labels: readonly string[],
  index: number,
  raw: string,
  known: readonly string[] = [],
): string[] {
  const label = normalizeLabel(raw);
  if (!label || labels.some((t, i) => i !== index && sameLabel(t, label)))
    return withoutLabel(labels, index);
  const next = [...labels];
  // A case-only edit of the same label keeps what the user typed.
  next[index] = sameLabel(labels[index], label) ? label : canonical(label, known);
  return next;
}

export function withoutLabel(labels: readonly string[], index: number): string[] {
  return labels.filter((_, i) => i !== index);
}

/** Removes then adds labels (case-insensitively), for bulk edits across transactions. */
export function applyLabelChanges(
  labels: readonly string[],
  add: readonly string[],
  remove: readonly string[],
): string[] {
  const kept = labels.filter((l) => !remove.some((r) => sameLabel(r, l)));
  return add.reduce<string[]>((acc, a) => withLabel(acc, a), kept);
}

/** True when the transaction carries the label (case-insensitively). */
export function hasLabel(tx: Pick<Transaction, "labels">, label: string): boolean {
  return (tx.labels ?? []).some((l) => sameLabel(l, label));
}

/** Labels in use with how many transactions carry each, sorted like collectLabels. */
export function countLabels(
  transactions: readonly Transaction[],
): { label: string; count: number }[] {
  return collectLabels(transactions).map((label) => ({
    label,
    count: transactions.reduce((n, tx) => n + (hasLabel(tx, label) ? 1 : 0), 0),
  }));
}

/** "any": the transaction has at least one of the labels; "all": it has every one. */
export type LabelMatch = "any" | "all";

/** Whether the transaction passes a label filter. An empty filter lets everything through. */
export function matchesLabels(
  tx: Pick<Transaction, "labels">,
  labels: readonly string[],
  mode: LabelMatch,
): boolean {
  if (labels.length === 0) return true;
  return mode === "all"
    ? labels.every((l) => hasLabel(tx, l))
    : labels.some((l) => hasLabel(tx, l));
}

/** Adds the label if missing, removes it (case-insensitively) if present. */
export function toggleLabel(labels: readonly string[], label: string): string[] {
  return labels.some((l) => sameLabel(l, label))
    ? labels.filter((l) => !sameLabel(l, label))
    : [...labels, label];
}

/** The spelling a rename of `from` to `raw` writes: normalized, reusing a known label's
 *  spelling unless it's a case-only edit of `from` itself. "" means invalid. */
export function renameTarget(from: string, raw: string, known: readonly string[]): string {
  const label = normalizeLabel(raw);
  if (!label || sameLabel(from, label)) return label;
  return canonical(label, known);
}

/** Replaces `from` with `to` in place; merges into `to` when the list already has it. */
export function replaceLabel(labels: readonly string[], from: string, to: string): string[] {
  return cleanLabels(labels.map((l) => (sameLabel(l, from) ? to : l)));
}
