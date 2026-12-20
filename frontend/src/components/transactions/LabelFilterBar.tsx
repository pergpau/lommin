import { faTag, faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useTranslation } from "react-i18next";
import type { LabelFilter } from "../../hooks/useLabelFilter";
import { toggleLabel } from "../../lib/labels";

/** The active label filter as removable chips plus the any/all switch, for the strip under
 *  the transaction list's header. Renders nothing when no label is selected. */
export default function LabelFilterBar({ filter }: { filter: LabelFilter }) {
  const { t } = useTranslation("transactions");
  if (filter.active.length === 0) return null;
  return (
    <div className="px-4 py-2 border-b border-border bg-surface-2/50 flex flex-wrap items-center gap-1.5">
      {filter.active.map((label) => (
        <span
          key={label}
          className="inline-flex items-center gap-1.5 min-w-0 max-w-full pl-2 pr-1 py-0.5 rounded-full text-xs font-medium bg-accent/10 text-accent border border-accent/30"
        >
          <FontAwesomeIcon icon={faTag} className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{label}</span>
          <button
            className="w-4 h-4 shrink-0 flex items-center justify-center rounded-full hover:bg-accent/20 transition-colors"
            onClick={() => filter.update((prev) => toggleLabel(prev, label))}
            aria-label={t("labelFilter.remove", { label })}
            title={t("labelFilter.remove", { label })}
          >
            <FontAwesomeIcon icon={faXmark} className="w-2.5 h-2.5" />
          </button>
        </span>
      ))}
      {filter.active.length > 1 && (
        <div
          className="flex rounded-full overflow-hidden border border-border text-[11px] font-medium"
          role="group"
          aria-label={t("labelFilter.matchLabel")}
        >
          {(["any", "all"] as const).map((m) => (
            <button
              key={m}
              className={`px-2 py-0.5 transition-colors ${filter.match === m ? "bg-accent text-white" : "text-muted hover:text-text"}`}
              onClick={() => filter.setMatch(m)}
              aria-pressed={filter.match === m}
              title={t("labelFilter.matchHint." + m)}
            >
              {t("labelFilter.match." + m)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
