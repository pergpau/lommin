import { useCallback, useMemo, useState } from "react";
import type { ChartMode } from "../components/charts/MonthlyChart";
import { countLabels } from "../lib/labels";
import {
  buildView,
  periodLabel,
  type Breakdown,
  type MonthBar,
  type Perspective,
  type TransactionView,
  type ViewTransaction,
} from "../lib/transactionView";
import type { Account, Transaction } from "../lib/types";
import { useLabelFilter, type LabelFilter } from "./useLabelFilter";

export interface TransactionViewState {
  /** The view without the label filter: account lists, header counts, label counts. */
  base: TransactionView;
  /** Props for `TransactionTable`'s label menu. */
  labelFilter: { filter: LabelFilter; counts: { label: string; count: number }[] };
  /** Props for `MonthlyChart`, built from the label-filtered view. */
  chart: {
    bars: MonthBar[];
    activeKey: string | null;
    onSelect: (key: string) => void;
    mode: ChartMode;
    onModeChange: (mode: ChartMode) => void;
  };
  /** The selected period of the label-filtered view; key null means every period. */
  period: {
    key: string | null;
    subtitle: string | undefined;
    transactions: ViewTransaction[];
    breakdown: Breakdown;
  };
}

/**
 * A page's Transaction view with its label filter, chart mode and period selection.
 *
 * `defaultPeriod` says what is selected when nothing (still shown) is: "latest" keeps the
 * newest bar selected and a click always selects; "all" shows every period and a click
 * on the selected bar deselects it. A change of `resetKey` clears selection, chart mode
 * and label filter.
 */
export function useTransactionView(input: {
  accounts: Account[];
  transactions: Transaction[];
  perspective: Perspective;
  defaultPeriod: "latest" | "all";
  resetKey?: string;
}): TransactionViewState {
  const { accounts, transactions, perspective, defaultPeriod, resetKey } = input;
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<ChartMode>("month");
  const filter = useLabelFilter();
  const { apply } = filter;

  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setSelected(null);
    setMode("month");
    filter.update(() => []);
  }

  const base = useMemo(
    () => buildView({ accounts, transactions, mode: perspective }),
    [accounts, transactions, perspective],
  );
  const counts = useMemo(() => countLabels(base.transactions), [base]);
  const view = useMemo(() => {
    const filtered = apply(transactions);
    return filtered === transactions
      ? base
      : buildView({ accounts, transactions: filtered, mode: perspective });
  }, [apply, base, accounts, transactions, perspective]);

  const bars = mode === "month" ? view.monthly : view.yearly;
  const key =
    bars.find((b) => b.key === selected)?.key ??
    (defaultPeriod === "latest" ? (bars[bars.length - 1]?.key ?? null) : null);

  const onSelect = useCallback(
    (k: string) => setSelected((prev) => (defaultPeriod === "all" && prev === k ? null : k)),
    [defaultPeriod],
  );
  const onModeChange = useCallback((m: ChartMode) => {
    setMode(m);
    setSelected(null);
  }, []);

  const periodTransactions = useMemo(() => view.transactionsIn(key), [view, key]);
  const breakdown = useMemo(() => view.breakdownIn(key), [view, key]);

  return {
    base,
    labelFilter: { filter, counts },
    chart: { bars, activeKey: key, onSelect, mode, onModeChange },
    period: {
      key,
      subtitle: key ? periodLabel(key) : undefined,
      transactions: periodTransactions,
      breakdown,
    },
  };
}
