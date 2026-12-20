import { faCheck, faPlus, faTag, faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  LABEL_MAX_LENGTH,
  renameLabel,
  sameLabel,
  withLabel,
  withoutLabel,
} from "../../lib/labels";

const MAX_SUGGESTIONS = 6;

export const LABEL_PILL =
  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border border-border";

interface LabelEditorProps {
  labels: string[] | undefined;
  knownLabels: string[];
  onChange: (labels: string[]) => void;
}

export default function LabelEditor({
  labels: labelsProp,
  knownLabels,
  onChange,
}: LabelEditorProps) {
  const { t } = useTranslation("transactions");
  // Local copy so consecutive edits build on each other before the page has reloaded.
  const [labels, setLabels] = useState(labelsProp ?? []);
  const [prevProp, setPrevProp] = useState(labelsProp);
  if (labelsProp !== prevProp) {
    setPrevProp(labelsProp);
    setLabels(labelsProp ?? []);
  }
  const [editing, setEditing] = useState<number | "new" | null>(null);

  const commit = (next: string[]) => {
    setLabels(next);
    onChange(next);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-end gap-1.5">
      {labels.map((label, i) =>
        editing === i ? (
          <LabelInput
            key={i}
            initial={label}
            exclude={labels}
            knownLabels={knownLabels}
            onSubmit={(value) => {
              if (value !== label) commit(renameLabel(labels, i, value, knownLabels));
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <LabelPill
            key={i}
            label={label}
            onClick={() => setEditing(i)}
            clickTitle={t("detail.editLabel")}
            onRemove={() => commit(withoutLabel(labels, i))}
          />
        ),
      )}

      {editing === "new" ? (
        <LabelInput
          exclude={labels}
          knownLabels={knownLabels}
          keepOpenOnEnter
          onSubmit={(value, keepOpen) => {
            if (value.trim()) commit(withLabel(labels, value, knownLabels));
            if (!keepOpen) setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <AddLabelButton onClick={() => setEditing("new")} />
      )}
    </div>
  );
}

export function LabelPill({
  label,
  onClick,
  clickTitle,
  onRemove,
  partial,
}: {
  label: string;
  onClick?: () => void;
  clickTitle?: string;
  onRemove: () => void;
  /** Shown as "n/total" with a dashed border, for labels only some transactions have. */
  partial?: { count: number; total: number };
}) {
  const { t } = useTranslation("transactions");
  const content = (
    <>
      <FontAwesomeIcon icon={faTag} className="w-3 h-3 text-muted shrink-0" />
      <span className="truncate max-w-[12rem]">{label}</span>
      {partial && (
        <span className="text-muted tabular-nums">
          {partial.count}/{partial.total}
        </span>
      )}
    </>
  );
  return (
    <span
      className={`${LABEL_PILL} max-w-full ${partial ? "border-dashed text-muted" : "bg-surface-2 text-text"}`}
    >
      {onClick ? (
        <button
          className="inline-flex items-center gap-1.5 min-w-0 hover:opacity-70 transition-opacity"
          title={clickTitle}
          onClick={onClick}
        >
          {content}
        </button>
      ) : (
        <span className="inline-flex items-center gap-1.5 min-w-0">{content}</span>
      )}
      <button
        className="text-muted hover:text-text leading-none"
        title={t("detail.removeLabel")}
        aria-label={t("detail.removeLabel")}
        onClick={onRemove}
      >
        <FontAwesomeIcon icon={faXmark} className="w-3 h-3" />
      </button>
    </span>
  );
}

export function AddLabelButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation("transactions");
  return (
    <button
      className="inline-flex items-center justify-center w-[26px] h-[26px] rounded-full text-xs border border-border text-muted hover:text-text hover:border-text/30 transition-colors"
      title={t("detail.addLabel")}
      aria-label={t("detail.addLabel")}
      onClick={onClick}
    >
      <FontAwesomeIcon icon={faPlus} className="w-3 h-3" />
    </button>
  );
}

/**
 * Inline label input with suggestions from known labels. Renders the input plus a
 * full-width suggestion row, so place it inside a `flex-wrap` container.
 * Enter submits (keeping the input open when keepOpenOnEnter), the check button
 * submits and closes, Escape or clicking outside cancels.
 */
export function LabelInput({
  initial = "",
  exclude,
  knownLabels,
  keepOpenOnEnter = false,
  align = "end",
  onSubmit,
  onCancel,
}: {
  initial?: string;
  exclude: string[];
  knownLabels: string[];
  keepOpenOnEnter?: boolean;
  /** Alignment of the suggestion row; match the surrounding container. */
  align?: "start" | "end";
  onSubmit: (value: string, keepOpen: boolean) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("transactions");
  const [draft, setDraft] = useState(initial);

  const submit = (value: string, keepOpen: boolean) => {
    onSubmit(value, keepOpen);
    if (keepOpen) setDraft("");
  };

  const query = draft.trim().toLocaleLowerCase("nb");
  const suggestions = knownLabels
    .filter(
      (k) =>
        !exclude.some((label) => sameLabel(label, k)) &&
        k.toLocaleLowerCase("nb").includes(query) &&
        !sameLabel(k, draft.trim()),
    )
    .slice(0, MAX_SUGGESTIONS);

  return (
    <>
      <span className="relative inline-flex items-center">
        <input
          autoFocus
          type="text"
          enterKeyHint="done"
          maxLength={LABEL_MAX_LENGTH}
          className="w-36 text-xs text-text bg-surface-2 border border-border rounded-full pl-2.5 pr-8 py-1 focus:outline-none focus:ring-1 focus:ring-accent"
          placeholder={t("detail.labelPlaceholder")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={onCancel}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault();
              submit(draft, keepOpenOnEnter);
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onCancel();
            }
          }}
        />
        <button
          className="absolute right-0.5 inline-flex items-center justify-center w-[22px] h-[22px] rounded-full bg-accent text-white hover:opacity-80 transition-opacity"
          title={t("detail.acceptLabel")}
          aria-label={t("detail.acceptLabel")}
          // Keep focus in the input so its blur doesn't cancel before the click lands.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => submit(draft, false)}
        >
          <FontAwesomeIcon icon={faCheck} className="w-2.5 h-2.5" />
        </button>
      </span>
      {suggestions.length > 0 && (
        <div
          className={`basis-full flex flex-wrap gap-1.5 ${align === "end" ? "justify-end" : "justify-start"}`}
        >
          {suggestions.map((s) => (
            <button
              key={s}
              className={`${LABEL_PILL} border-dashed text-muted hover:text-text hover:border-text/30 transition-colors`}
              // Keep focus in the input so its blur doesn't cancel before the click lands.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => submit(s, keepOpenOnEnter)}
            >
              <FontAwesomeIcon icon={faTag} className="w-3 h-3" />
              <span className="truncate max-w-[12rem]">{s}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
