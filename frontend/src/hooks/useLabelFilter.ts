import { useCallback, useState } from "react";
import { type LabelMatch, matchesLabels } from "../lib/labels";
import type { Transaction } from "../lib/types";

export type LabelFilter = {
  active: string[];
  match: LabelMatch;
  /** Functional update, so async callers (rename/delete) never work on a stale list. */
  update: (fn: (prev: string[]) => string[]) => void;
  setMatch: (match: LabelMatch) => void;
  apply: <T extends Transaction>(transactions: T[]) => T[];
};

/** A page's label filter: which labels are selected and whether a transaction needs any or
 *  all of them. The page applies it before building its view. */
export function useLabelFilter(): LabelFilter {
  const [active, setActive] = useState<string[]>([]);
  const [match, setMatch] = useState<LabelMatch>("any");

  const update = useCallback((fn: (prev: string[]) => string[]) => setActive(fn), []);

  const apply = useCallback(
    <T extends Transaction>(transactions: T[]): T[] =>
      active.length > 0
        ? transactions.filter((tx) => matchesLabels(tx, active, match))
        : transactions,
    [active, match],
  );

  return { active, match, update, setMatch, apply };
}
