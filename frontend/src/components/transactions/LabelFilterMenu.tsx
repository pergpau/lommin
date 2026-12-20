import { faCheck, faPen, faTag, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useDropdown } from "../../hooks/useDropdown";
import { LABEL_MAX_LENGTH, sameLabel } from "../../lib/labels";
import DeleteConfirmModal from "../ui/DeleteConfirmModal";
import { dropdownItemClass } from "../ui/DropdownMenu";

type LabelFilterMenuProps = {
  labels: { label: string; count: number }[];
  active: string[];
  onToggle: (label: string) => void;
  onClear: () => void;
  /** When set, each label gets a pencil that renames it on every transaction. */
  onRename?: (from: string, to: string) => void;
  /** When set, each label gets a trash can that removes it from every transaction. */
  onDelete?: (label: string) => void;
};

const ICON_BUTTON =
  "shrink-0 w-7 h-7 flex items-center justify-center rounded text-muted hover:text-text hover:bg-surface transition-colors";

// Multi-select: stays open while toggling, so several labels can be picked in one go.
export default function LabelFilterMenu({
  labels,
  active,
  onToggle,
  onClear,
  onRename,
  onDelete,
}: LabelFilterMenuProps) {
  const { t } = useTranslation("transactions");
  const { open, toggle, close, ref } = useDropdown<HTMLDivElement>();
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  // Active labels absent from the current period stay listed so they can be unchecked.
  const items = [
    ...labels,
    ...active
      .filter((a) => !labels.some(({ label }) => sameLabel(label, a)))
      .map((label) => ({ label, count: 0 })),
  ];

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        className={
          "relative w-8 h-8 flex items-center justify-center rounded-md text-xs transition-colors " +
          (active.length > 0
            ? "bg-accent text-white shadow-sm"
            : "text-muted hover:bg-surface-2 hover:text-text")
        }
        onClick={() => {
          setEditing(null);
          toggle();
        }}
        title={t("labelFilter.button")}
        aria-label={t("labelFilter.button")}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <FontAwesomeIcon icon={faTag} />
        {active.length > 1 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-surface text-accent border border-accent/40 text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums">
            {active.length}
          </span>
        )}
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 card py-1 z-30 shadow-lg w-64 max-h-72 overflow-y-auto"
          role="menu"
        >
          {items.map(({ label, count }) => {
            if (editing && sameLabel(editing, label)) {
              return (
                <RenameRow
                  key={label}
                  initial={label}
                  onSubmit={(to) => {
                    if (to.trim() && to !== label) onRename?.(label, to);
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                />
              );
            }
            const selected = active.some((a) => sameLabel(a, label));
            return (
              <div
                key={label}
                className="flex items-center pr-2 hover:bg-surface-2 transition-colors"
              >
                <button
                  role="menuitemcheckbox"
                  aria-checked={selected}
                  className={`flex flex-1 min-w-0 items-center gap-2 pl-4 pr-2 py-2 text-sm text-left ${selected ? "text-accent font-medium" : "text-text"}`}
                  onClick={() => onToggle(label)}
                >
                  <FontAwesomeIcon
                    icon={selected ? faCheck : faTag}
                    className={`w-3 shrink-0 ${selected ? "" : "text-muted"}`}
                  />
                  <span className="flex-1 truncate">{label}</span>
                  <span className="text-xs text-muted tabular-nums">{count}</span>
                </button>
                {onRename && (
                  <button
                    className={ICON_BUTTON}
                    onClick={() => setEditing(label)}
                    title={t("labelFilter.rename", { label })}
                    aria-label={t("labelFilter.rename", { label })}
                  >
                    <FontAwesomeIcon icon={faPen} className="w-3 h-3" />
                  </button>
                )}
                {onDelete && (
                  <button
                    className={`${ICON_BUTTON} hover:text-danger`}
                    onClick={() => setDeleting(label)}
                    title={t("labelFilter.delete", { label })}
                    aria-label={t("labelFilter.delete", { label })}
                  >
                    <FontAwesomeIcon icon={faTrashCan} className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          {active.length > 0 && (
            <>
              <div className="my-1 border-t border-border" />
              <button
                className={`${dropdownItemClass} text-muted`}
                onClick={() => {
                  onClear();
                  close();
                }}
              >
                {t("labelFilter.clearAll")}
              </button>
            </>
          )}
        </div>
      )}
      <DeleteConfirmModal
        open={deleting != null}
        title={t("labelFilter.deleteTitle", { label: deleting })}
        body={t("labelFilter.deleteBody", { label: deleting })}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) onDelete?.(deleting);
          setDeleting(null);
        }}
      />
    </div>
  );
}

// Enter or the check button saves, Escape or clicking elsewhere cancels.
function RenameRow({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("transactions");
  const [draft, setDraft] = useState(initial);
  return (
    <div className="flex items-center gap-1 pl-3 pr-2 py-1">
      <input
        autoFocus
        type="text"
        enterKeyHint="done"
        maxLength={LABEL_MAX_LENGTH}
        className="flex-1 min-w-0 text-sm text-text bg-surface-2 border border-border rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-accent"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={onCancel}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            onSubmit(draft);
          } else if (e.key === "Escape") {
            // Cancel the edit without also closing the menu.
            e.preventDefault();
            e.stopPropagation();
            onCancel();
          }
        }}
      />
      <button
        className="shrink-0 w-7 h-7 flex items-center justify-center rounded-md bg-accent text-white hover:opacity-80 transition-opacity"
        title={t("detail.acceptLabel")}
        aria-label={t("detail.acceptLabel")}
        // Keep focus in the input so its blur doesn't cancel before the click lands.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onSubmit(draft)}
      >
        <FontAwesomeIcon icon={faCheck} className="w-3 h-3" />
      </button>
    </div>
  );
}
