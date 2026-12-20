import { faPlus, faTag, faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  renameLabel,
  sameLabel,
  LABEL_MAX_LENGTH,
  withoutLabel,
  withLabel,
} from "../../lib/labels";

interface LabelEditorProps {
  labels: string[] | undefined;
  knownLabels: string[];
  onChange: (labels: string[]) => void;
}

const MAX_SUGGESTIONS = 6;

const PILL =
  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border border-border";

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
  const [draft, setDraft] = useState("");

  const commit = (next: string[]) => {
    setLabels(next);
    onChange(next);
  };

  const close = () => {
    setEditing(null);
    setDraft("");
  };

  const apply = (value: string, keepOpen: boolean) => {
    if (editing === "new") {
      if (value.trim()) commit(withLabel(labels, value, knownLabels));
      if (keepOpen) setDraft("");
      else close();
    } else if (editing !== null) {
      if (value !== labels[editing]) commit(renameLabel(labels, editing, value, knownLabels));
      close();
    }
  };

  const query = draft.trim().toLocaleLowerCase("nb");
  const suggestions =
    editing === null
      ? []
      : knownLabels
          .filter(
            (k) =>
              !labels.some((label) => sameLabel(label, k)) &&
              k.toLocaleLowerCase("nb").includes(query) &&
              !sameLabel(k, draft.trim()),
          )
          .slice(0, MAX_SUGGESTIONS);

  const input = (
    <input
      autoFocus
      type="text"
      enterKeyHint="done"
      maxLength={LABEL_MAX_LENGTH}
      className="w-36 text-xs text-text bg-surface-2 border border-border rounded-full px-2.5 py-1 focus:outline-none focus:ring-1 focus:ring-accent"
      placeholder={t("detail.labelPlaceholder")}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => apply(draft, false)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") {
          e.preventDefault();
          apply(draft, editing === "new");
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    />
  );

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {labels.map((label, i) =>
        editing === i ? (
          <span key={i}>{input}</span>
        ) : (
          <span key={i} className={`${PILL} bg-surface-2 text-text max-w-full`}>
            <button
              className="inline-flex items-center gap-1.5 min-w-0 hover:opacity-70 transition-opacity"
              title={t("detail.editLabel")}
              onClick={() => {
                setEditing(i);
                setDraft(label);
              }}
            >
              <FontAwesomeIcon icon={faTag} className="w-3 h-3 text-muted shrink-0" />
              <span className="truncate max-w-[12rem]">{label}</span>
            </button>
            <button
              className="text-muted hover:text-text leading-none"
              title={t("detail.removeLabel")}
              aria-label={t("detail.removeLabel")}
              onClick={() => commit(withoutLabel(labels, i))}
            >
              <FontAwesomeIcon icon={faXmark} className="w-3 h-3" />
            </button>
          </span>
        ),
      )}

      {editing === "new" ? (
        input
      ) : (
        <button
          className="inline-flex items-center justify-center w-[26px] h-[26px] rounded-full text-xs border border-border text-muted hover:text-text hover:border-text/30 transition-colors"
          title={t("detail.addLabel")}
          aria-label={t("detail.addLabel")}
          onClick={() => {
            setEditing("new");
            setDraft("");
          }}
        >
          <FontAwesomeIcon icon={faPlus} className="w-3 h-3" />
        </button>
      )}

      {suggestions.length > 0 && (
        <div className="basis-full flex flex-wrap justify-end gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              className={`${PILL} border-dashed text-muted hover:text-text hover:border-text/30 transition-colors`}
              // Keep focus in the input so its blur doesn't commit the half-typed draft first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => apply(s, editing === "new")}
            >
              <FontAwesomeIcon icon={faTag} className="w-3 h-3" />
              <span className="truncate max-w-[12rem]">{s}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
