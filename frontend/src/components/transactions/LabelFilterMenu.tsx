import { faCheck, faTag } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useTranslation } from "react-i18next";
import { useDropdown } from "../../hooks/useDropdown";
import { sameLabel } from "../../lib/labels";
import { dropdownItemClass } from "../ui/DropdownMenu";

type LabelFilterMenuProps = {
  labels: { label: string; count: number }[];
  active: string[];
  onToggle: (label: string) => void;
  onClear: () => void;
};

// Multi-select: stays open while toggling, so several labels can be picked in one go.
export default function LabelFilterMenu({
  labels,
  active,
  onToggle,
  onClear,
}: LabelFilterMenuProps) {
  const { t } = useTranslation("transactions");
  const { open, toggle, close, ref } = useDropdown<HTMLDivElement>();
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
        onClick={toggle}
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
          className="absolute right-0 top-full mt-1 card py-1 z-30 shadow-lg w-56 max-h-72 overflow-y-auto"
          role="menu"
        >
          {items.map(({ label, count }) => {
            const selected = active.some((a) => sameLabel(a, label));
            return (
              <button
                key={label}
                role="menuitemcheckbox"
                aria-checked={selected}
                className={`${dropdownItemClass} ${selected ? "text-accent font-medium" : "text-text"}`}
                onClick={() => onToggle(label)}
              >
                <FontAwesomeIcon
                  icon={selected ? faCheck : faTag}
                  className={`w-3 shrink-0 ${selected ? "" : "text-muted"}`}
                />
                <span className="flex-1 truncate">{label}</span>
                <span className="text-xs text-muted tabular-nums">{count}</span>
              </button>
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
    </div>
  );
}
