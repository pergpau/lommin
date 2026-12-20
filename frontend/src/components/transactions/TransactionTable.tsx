import { faListCheck } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PAGE_SIZE } from "../../constants";
import { useSimilarSuggestions } from "../../hooks/useSimilarSuggestions";
import type { Transaction } from "../../lib/data";
import {
  batchDeleteTransactions,
  batchSetCategoryId,
  batchSetComment,
  batchSetCustomDate,
  batchSetExcludeFromCalculations,
  batchUpdateLabels,
  deleteLabelEverywhere,
  renameLabelEverywhere,
  setCategoryId,
} from "../../lib/data";
import { effectiveDate, fmtDate } from "../../lib/format";
import { replaceLabel, sameLabel, toggleLabel } from "../../lib/labels";
import type { LabelFilter } from "../../hooks/useLabelFilter";
import EmptyState from "../ui/EmptyState";
import DeleteConfirmModal from "../ui/DeleteConfirmModal";
import SearchInput from "../ui/SearchInput";
import BulkActionBar from "./BulkActionBar";
import BulkEditSheet, { type BulkEditChanges } from "./BulkEditSheet";
import CategoryPicker from "./CategoryPicker";
import LabelFilterBar from "./LabelFilterBar";
import LabelFilterMenu from "./LabelFilterMenu";
import { SimilarSuggestions } from "./SimilarTransactionsModal";
import TransactionDetail from "./TransactionDetail";
import type { NewTransactions } from "../../hooks/useSyncState";
import TransactionRow from "./TransactionRow";

type TransactionTableProps = {
  transactions: (Transaction & { share?: number; viewAmount?: number })[];
  pageSize?: number;
  subtitle?: string;
  emptyMessage?: string;
  // When set, rows become editable (category picker, bulk select, detail edits)
  // and this is called after every write.
  onMutated?: () => void;
  newTx?: NewTransactions;
  // The page's label filter. When set, the header gets the label menu and row labels
  // add to the filter. `transactions` must already be filtered by it.
  labelFilter?: { filter: LabelFilter; counts: { label: string; count: number }[] };
};

export default function TransactionTable({
  transactions,
  pageSize = PAGE_SIZE,
  subtitle,
  emptyMessage,
  onMutated,
  newTx,
  labelFilter,
}: TransactionTableProps) {
  const { t } = useTranslation("transactions");
  const [page, setPage] = useState(0);
  // Set by the list's own writes, so the reload they trigger keeps the current page.
  const [keepPage, setKeepPage] = useState(false);
  const handleMutated =
    onMutated &&
    (() => {
      setKeepPage(true);
      onMutated();
    });
  const [prevTransactions, setPrevTransactions] = useState(transactions);
  const [search, setSearch] = useState("");
  const [pickerFor, setPickerFor] = useState<Transaction | null>(null);
  const [detailForId, setDetailForId] = useState<string | null>(null);
  const { suggestions, checkForSimilar, applySuggestions, closeSuggestions } =
    useSimilarSuggestions(handleMutated);
  const detailFor = detailForId ? (transactions.find((tx) => tx.id === detailForId) ?? null) : null;

  const editable = !!onMutated;
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  if (prevTransactions !== transactions) {
    setPrevTransactions(transactions);
    if (keepPage) setKeepPage(false);
    else setPage(0);
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const existing = new Set(transactions.map((tx) => tx.id));
      const next = new Set([...prev].filter((id) => existing.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }

  const filtered = search
    ? transactions.filter((tx) => {
        const q = search.toLowerCase();
        return (
          (tx.description ?? "").toLowerCase().includes(q) ||
          String(Math.abs(tx.amount)).includes(q) ||
          fmtDate(effectiveDate(tx)).toLowerCase().includes(q) ||
          (tx.labels ?? []).some((l) => l.toLowerCase().includes(q))
        );
      })
    : transactions;

  const labels = labelFilter?.filter;
  const hasLabelMenu =
    !!labelFilter && (labelFilter.counts.length > 0 || labelFilter.filter.active.length > 0);

  async function handleRenameLabel(from: string, to: string) {
    const target = await renameLabelEverywhere(from, to);
    if (!target) return;
    labels?.update((prev) => replaceLabel(prev, from, target));
    handleMutated?.();
  }

  async function handleDeleteLabel(label: string) {
    await deleteLabelEverywhere(label);
    labels?.update((prev) => prev.filter((l) => !sameLabel(l, label)));
    handleMutated?.();
  }

  // From a row badge: only ever narrows towards that label, never removes it.
  function addLabelFilter(label: string) {
    labels?.update((prev) => (prev.some((l) => sameLabel(l, label)) ? prev : [...prev, label]));
  }

  const totalPages = Math.ceil(filtered.length / pageSize);
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0));
  const pageItems = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const selectedFilteredCount = filtered.reduce(
    (acc, tx) => acc + (selectedIds.has(tx.id) ? 1 : 0),
    0,
  );
  const allSelected = filtered.length > 0 && selectedFilteredCount === filtered.length;
  const someSelected = selectedFilteredCount > 0;

  async function handleCategorySelect(categoryId: number | undefined) {
    if (!pickerFor || !editable) return;
    const tx = pickerFor;
    await setCategoryId(tx.id, categoryId);
    handleMutated?.();
    setPickerFor(null);
    await checkForSimilar(tx, categoryId);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) filtered.forEach((tx) => next.delete(tx.id));
      else filtered.forEach((tx) => next.add(tx.id));
      return next;
    });
  }

  function enterSelectMode(firstId?: string) {
    setSelectMode(true);
    if (firstId) setSelectedIds(new Set([firstId]));
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
    setBulkEditOpen(false);
    setBulkDeleteOpen(false);
  }

  async function applyBulkEdit(changes: BulkEditChanges) {
    const ids = [...selectedIds];
    if (changes.categoryId) await batchSetCategoryId(ids, changes.categoryId.value);
    if (changes.customDate) await batchSetCustomDate(ids, changes.customDate.value);
    if (changes.excludeFromCalculations)
      await batchSetExcludeFromCalculations(ids, changes.excludeFromCalculations.value);
    if (changes.comment) await batchSetComment(ids, changes.comment.value);
    if (changes.labels) await batchUpdateLabels(ids, changes.labels.add, changes.labels.remove);
    exitSelectMode();
    handleMutated?.();
  }

  async function applyBulkDelete() {
    await batchDeleteTransactions([...selectedIds]);
    setBulkDeleteOpen(false);
    setBulkEditOpen(false);
    setSelectedIds(new Set());
    handleMutated?.();
  }

  // With a label filter on, keep the frame so the filter stays visible and removable.
  if (transactions.length === 0 && !labels?.active.length) {
    return <EmptyState message={emptyMessage ?? t("table.empty")} />;
  }

  return (
    <>
      <div className="card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border flex items-center gap-3 min-h-[44px]">
          <div className={"flex-1" + (selectMode ? " invisible sm:visible" : "")}>
            <h2 className="text-sm font-medium text-text">
              {t("table.title")}: {filtered.length}
            </h2>
            {subtitle && <p className="text-xs text-muted leading-tight">{subtitle}</p>}
          </div>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(0);
            }}
            placeholder={t("table.searchPlaceholder")}
          />
          {selectMode && (
            <label className="flex items-center gap-2 shrink-0 cursor-pointer text-sm text-text">
              <span className="hidden sm:inline">{t("bulk.selectAll")}</span>
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someSelected && !allSelected;
                }}
                onChange={toggleSelectAll}
                className="w-4 h-4 accent-accent"
              />
            </label>
          )}
          {(hasLabelMenu || editable) && (
            // Icon buttons sit closer together than the header's other items.
            // The select toggle is desktop-only, so hide the group on mobile when it's alone.
            <div
              className={`items-center gap-1 shrink-0 ${hasLabelMenu ? "flex" : "hidden sm:flex"}`}
            >
              {hasLabelMenu && labelFilter && (
                <LabelFilterMenu
                  labels={labelFilter.counts}
                  active={labelFilter.filter.active}
                  onToggle={(label) =>
                    labelFilter.filter.update((prev) => toggleLabel(prev, label))
                  }
                  onClear={() => labelFilter.filter.update(() => [])}
                  onRename={editable ? (from, to) => void handleRenameLabel(from, to) : undefined}
                  onDelete={editable ? (label) => void handleDeleteLabel(label) : undefined}
                />
              )}
              {editable && (
                <button
                  className={
                    "shrink-0 hidden sm:flex w-8 h-8 items-center justify-center rounded-md text-xs transition-colors " +
                    (selectMode
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:bg-surface-2 hover:text-text")
                  }
                  onClick={() => (selectMode ? exitSelectMode() : enterSelectMode())}
                  title={selectMode ? t("bulk.done") : t("bulk.select")}
                  aria-label={selectMode ? t("bulk.done") : t("bulk.select")}
                  aria-pressed={selectMode}
                >
                  <FontAwesomeIcon icon={faListCheck} />
                </button>
              )}
            </div>
          )}
        </div>
        {labels && <LabelFilterBar filter={labels} />}
        <div className="divide-y divide-border">
          {pageItems.length === 0 ? (
            <EmptyState message={t("table.empty")} bare />
          ) : (
            pageItems.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                onClick={() => setDetailForId(tx.id)}
                onCategoryClick={editable ? () => setPickerFor(tx) : undefined}
                ownershipShare={tx.share}
                selectMode={selectMode}
                selected={selectedIds.has(tx.id)}
                newSince={newTx?.ids.has(tx.id) ? newTx.at : undefined}
                onToggleSelect={() => toggleSelect(tx.id)}
                onLabelClick={labels ? addLabelFilter : undefined}
                onLongPress={editable ? () => enterSelectMode(tx.id) : undefined}
              />
            ))
          )}
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between">
            <span className="text-xs text-muted">
              {t("table.pagination", {
                from: currentPage * pageSize + 1,
                to: Math.min((currentPage + 1) * pageSize, filtered.length),
                total: filtered.length,
              })}
            </span>
            <div className="flex items-center gap-1">
              <button
                className="btn-ghost px-2 py-1 text-xs disabled:opacity-30"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                {t("table.prevPage")}
              </button>
              <button
                className="btn-ghost px-2 py-1 text-xs disabled:opacity-30"
                disabled={currentPage >= totalPages - 1}
                onClick={() => setPage(currentPage + 1)}
              >
                {t("table.nextPage")}
              </button>
            </div>
          </div>
        )}
      </div>

      {selectMode && !bulkEditOpen && (
        <BulkActionBar
          count={selectedIds.size}
          onEdit={() => setBulkEditOpen(true)}
          onClose={exitSelectMode}
        />
      )}

      {bulkEditOpen && (
        <BulkEditSheet
          transactions={transactions.filter((tx) => selectedIds.has(tx.id))}
          onSave={(changes) => void applyBulkEdit(changes)}
          onDelete={() => setBulkDeleteOpen(true)}
          onClose={() => setBulkEditOpen(false)}
        />
      )}

      {detailFor && (
        <TransactionDetail
          transaction={detailFor}
          onClose={() => setDetailForId(null)}
          onOpenCategoryPicker={editable ? (tx) => setPickerFor(tx) : undefined}
          onMutated={handleMutated}
        />
      )}

      {pickerFor && (
        <CategoryPicker
          currentCategoryId={pickerFor.categoryId}
          onSelect={handleCategorySelect}
          onClose={() => setPickerFor(null)}
        />
      )}

      <DeleteConfirmModal
        open={bulkDeleteOpen}
        title={t("bulk.deleteTitle", { count: selectedIds.size })}
        body={t("bulk.deleteBody", { count: selectedIds.size })}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={() => void applyBulkDelete()}
      />

      <SimilarSuggestions
        suggestions={suggestions}
        onApply={applySuggestions}
        onClose={closeSuggestions}
      />
    </>
  );
}
