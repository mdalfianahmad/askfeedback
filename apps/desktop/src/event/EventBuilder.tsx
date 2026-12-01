// Event builder (B5): form title and description, the question cards, autosave, Start collecting responses.
import { clipToLimit, textLength } from '@askfeedback/shared';
import { useEffect, useRef, useState } from 'react';
import { ItemHeader } from '../items/ItemHeader.tsx';
import { useItem } from '../items/useItem.ts';
import type { SaveStatus } from './autosave.ts';
import {
  DESCRIPTION_COUNTER_FROM,
  DESCRIPTION_MAX,
  FORM_MAX_QUESTIONS,
  LIMIT_NOTE,
  TITLE_MAX,
  addQuestion,
  duplicateAt,
  insertAt,
  moveTo,
  removeAt,
  titleMissing,
  updateQuestion,
  type DraftQuestion,
} from './formModel.ts';
import { QuestionCard } from './QuestionCard.tsx';
import { useFormDraft } from './useFormDraft.ts';
import './builder.css';

export const INTRO_KEPT =
  "These questions were kept from the last time you ran this event. Edit or delete any of them. Each question becomes a column in this event's spreadsheet.";
export const INTRO_NEW = "Add the questions people will answer. Each question becomes a column in this event's spreadsheet.";
export const TITLE_MISSING = 'Add a form title.';

export const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: 'Changes save as you type',
  pending: 'Changes save as you type',
  invalid: 'Not saved yet.',
  saving: 'Saving…',
  saved: 'All changes saved',
  failed: 'Not saved yet. Retrying…',
  stale: 'Not saved yet.',
  locked: 'Not saved yet.',
};

export const UNDO_MS = 5000;

export function EventBuilder({ itemId }: { itemId: string }) {
  const { item, name, update } = useItem(itemId);
  const form = useFormDraft(itemId, name);
  const draft = form.view?.draft ?? null;
  const status: SaveStatus = form.view?.status ?? 'idle';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ q: DraftQuestion; index: number } | null>(null);
  const dragging = useRef<string | null>(null);
  const count = draft?.questions.length ?? 0;
  const full = count >= FORM_MAX_QUESTIONS;

  // US-041-AC4: the "Question deleted" message lasts 5 seconds.
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const add = () => {
    if (!draft || full) return;
    const r = addQuestion(draft);
    form.edit(() => r.draft);
    setSelectedId(r.id);
  };
  const duplicate = (index: number) => {
    if (!draft || full) return;
    const r = duplicateAt(draft, index);
    form.edit(() => r.draft);
    setSelectedId(r.id);
  };
  const remove = (index: number) => {
    if (!draft) return;
    const r = removeAt(draft, index);
    form.edit(() => r.draft);
    setSelectedId(r.next);
    setUndo({ q: r.removed, index });
  };
  const move = (from: number, to: number) => form.edit((d) => moveTo(d, from, to));
  const dropOn = (to: number) => {
    const from = draft?.questions.findIndex((x) => x.id === dragging.current) ?? -1;
    dragging.current = null;
    if (from >= 0) move(from, to);
  };
  const restore = () => {
    if (!draft || !undo) return;
    form.edit((d) => insertAt(d, undo.index, undo.q));
    setSelectedId(undo.q.id);
    setUndo(null);
  };

  return (
    <div className="page builder-page">
      <span className="sr-only" data-testid="screen-name">
        Event builder
      </span>
      <div className="page-inner builder-inner">
        <ItemHeader
          item={item}
          title={name}
          onRenamed={update}
          above={
            <div className="builder-eyebrow">
              <span className="kind-tag event-tag">EVENT</span>
              <span className="save-status" role="status">
                {SAVE_TEXT[status]}
              </span>
            </div>
          }
        />
        {form.loadError ? (
          <div role="alert" className="hint-bad">
            {form.loadError}
          </div>
        ) : null}
        {draft ? (
          <div className="builder-body">
            <section className="form-head" aria-label="Form">
              <input
                className="plain form-title"
                aria-label="Form title"
                aria-invalid={titleMissing(draft) || undefined}
                value={draft.title}
                onChange={(e) => form.edit((d) => ({ ...d, title: clipToLimit(e.target.value, TITLE_MAX).text }))}
              />
              {titleMissing(draft) ? <div className="hint-bad">Add a form title.</div> : null}
              <textarea
                className="plain form-description"
                aria-label="Form description"
                rows={2}
                value={draft.description}
                onChange={(e) => form.edit((d) => ({ ...d, description: clipToLimit(e.target.value, DESCRIPTION_MAX).text }))}
              />
              {textLength(draft.description) >= DESCRIPTION_COUNTER_FROM ? (
                <div className="muted small counter-note">
                  {textLength(draft.description)} / {DESCRIPTION_MAX}
                </div>
              ) : null}
            </section>
            <div className="intro-note">{(item?.sittingsCount ?? 0) >= 1 ? INTRO_KEPT : INTRO_NEW}</div>
            <div className="builder-cols">
              <div className="q-list">
                {count === 0 ? <p className="muted empty-note">No questions yet. Add your first question.</p> : null}
                {draft.questions.map((q, i) => (
                  <QuestionCard
                    key={q.id}
                    q={q}
                    n={i + 1}
                    selected={q.id === selectedId}
                    onSelect={() => setSelectedId(q.id)}
                    onChange={(fn) => form.edit((d) => updateQuestion(d, q.id, fn))}
                    onDuplicate={() => duplicate(i)}
                    onDelete={() => remove(i)}
                    canDuplicate={!full}
                    limitNote={full ? LIMIT_NOTE : undefined}
                    onMove={(delta) => move(i, i + delta)}
                    canMoveUp={i > 0}
                    canMoveDown={i < count - 1}
                    onDragStart={() => (dragging.current = q.id)}
                    onDragEnd={() => (dragging.current = null)}
                    onDropHere={() => dropOn(i)}
                  />
                ))}
              </div>
              <div className="q-rail">
                <button type="button" className="q-add" aria-label="Add question" title={full ? LIMIT_NOTE : 'Add question'} disabled={full} onClick={add}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
                {full ? <div className="rail-note">{LIMIT_NOTE}</div> : null}
              </div>
            </div>
          </div>
        ) : null}
        {undo ? (
          <div role="status" aria-label="Undo delete" className="undo-toast">
            Question deleted.{' '}
            <button type="button" className="q-link" onClick={restore}>
              Undo
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
