// Event builder (B5): form title and description, the question cards, autosave, Start collecting responses.
import { clipToLimit, textLength } from '@askfeedback/shared';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client.ts';
import { useConnectivity } from '../banners/Connectivity.tsx';
import { START_FAILED } from '../session/StartStopButton.tsx';
import { startSession } from '../session/sessionApi.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { errorText, useSession } from '../session/Session.tsx';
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
export const STALE_TEXT = "These questions were changed on another computer. Your last change wasn't saved.";
export const LOCKED_TEXT = 'Questions are locked while responses are being collected. Stop the session to edit them.';
export const LOCKED_SAVE_TEXT = "Your last change wasn't saved because the session started.";
export const LEAVE_TEXT = 'Changes not saved yet. Leave anyway?';
export const START_UNSAVED = 'Changes not saved yet. Try again in a moment.';

export function EventBuilder({ itemId }: { itemId: string }) {
  const { navigate, api } = useSession();
  const { needsServer } = useConnectivity();
  const { item, name, update } = useItem(itemId);
  const form = useFormDraft(itemId, name);
  const draft = form.view?.draft ?? null;
  const status: SaveStatus = form.view?.status ?? 'idle';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ q: DraftQuestion; index: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [invalidId, setInvalidId] = useState<string | null>(null);
  const startBusy = useRef(false);
  const dragging = useRef<string | null>(null);
  const count = draft?.questions.length ?? 0;
  const full = count >= FORM_MAX_QUESTIONS;
  const stale = status === 'stale';
  const lockedBySave = status === 'locked';
  const locked = lockedBySave || item?.status === 'open';
  const frozen = stale;

  // US-021-AC5: the highlight stays until the next edit.
  useEffect(() => setInvalidId(null), [draft]);

  // US-041-AC4: the "Question deleted" message lasts 5 seconds.
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  /** US-021-AC4: save what is pending, start, open Event live. US-021-AC5: show what the relay refused. */
  const start = async () => {
    if (startBusy.current) return;
    startBusy.current = true;
    setStarting(true);
    setStartError(null);
    setInvalidId(null);
    try {
      if (!(await form.flush())) {
        setStartError(START_UNSAVED);
        return;
      }
      await startSession(api, itemId);
      navigate({ name: 'event', itemId });
    } catch (err) {
      if (err instanceof ApiError) {
        setStartError(err.message || START_FAILED);
        const index = (err.detail as { questionIndex?: unknown } | null | undefined)?.questionIndex;
        const target = err.code === 'FORM_INVALID' && typeof index === 'number' ? draft?.questions[index] : undefined;
        if (target) {
          // Set after the effect above has cleared the old highlight.
          setInvalidId(target.id);
          setSelectedId(target.id);
        }
      } else setStartError(err instanceof Error && err.message ? errorText(err) : START_FAILED);
    } finally {
      startBusy.current = false;
      setStarting(false);
    }
  };

  const add = () => {
    if (!draft || full || frozen) return;
    const r = addQuestion(draft);
    form.edit(() => r.draft);
    setSelectedId(r.id);
  };
  const duplicate = (index: number) => {
    if (!draft || full || frozen) return;
    const r = duplicateAt(draft, index);
    form.edit(() => r.draft);
    setSelectedId(r.id);
  };
  const remove = (index: number) => {
    if (!draft || frozen) return;
    const r = removeAt(draft, index);
    form.edit(() => r.draft);
    setSelectedId(r.next);
    setUndo({ q: r.removed, index });
  };
  const move = (from: number, to: number) => !frozen && form.edit((d) => moveTo(d, from, to));
  const dropOn = (to: number) => {
    const from = draft?.questions.findIndex((x) => x.id === dragging.current) ?? -1;
    dragging.current = null;
    if (from >= 0) move(from, to);
  };
  const restore = () => {
    if (!draft || !undo || frozen) return;
    form.edit((d) => insertAt(d, undo.index, undo.q));
    setSelectedId(undo.q.id);
    setUndo(null);
  };

  return (
    <div
      className="page builder-page"
      onClickCapture={(e) => {
        // US-045-AC6: the way back asks first while something is not saved.
        if (form.unsaved && (e.target as Element).closest('a.back-link')) {
          e.preventDefault();
          e.stopPropagation();
          setLeaving(true);
        }
      }}
    >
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
          actions={
            locked ? null : (
              <div className="start-wrap">
                <button type="button" className="session-btn start-btn" disabled={!draft || starting || stale || !!needsServer} title={needsServer} onClick={() => void start()}>
                  {starting ? 'Starting…' : 'Start collecting responses'}
                  {starting ? null : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  )}
                </button>
                {startError ? (
                  <div role="alert" className="hint-bad start-error">
                    {startError}
                  </div>
                ) : null}
              </div>
            )
          }
        />
        {form.loadError ? (
          <div role="alert" className="hint-bad">
            {form.loadError}
          </div>
        ) : null}
        {stale ? (
          <div role="alert" className="stale-banner">
            <span>{STALE_TEXT}</span>
            <button type="button" className="btn-primary" onClick={() => void form.loadLatest()}>
              Load latest
            </button>
          </div>
        ) : null}
        {locked ? (
          <div role="status" aria-label="Locked" className="locked-banner">
            {lockedBySave ? <div>{LOCKED_SAVE_TEXT}</div> : null}
            <div>{LOCKED_TEXT}</div>
            <a
              href="#live"
              className="back-link"
              onClick={(e) => {
                e.preventDefault();
                navigate({ name: 'event', itemId });
              }}
            >
              Go to live count
            </a>
          </div>
        ) : null}
        {draft && item ? (
          <div className="builder-body">
            <section className="form-head" aria-label="Form">
              <input
                className="plain form-title"
                aria-label="Form title"
                aria-invalid={titleMissing(draft) || undefined}
                disabled={frozen || locked}
                value={draft.title}
                onChange={(e) => form.edit((d) => ({ ...d, title: clipToLimit(e.target.value, TITLE_MAX).text }))}
              />
              {titleMissing(draft) ? <div className="hint-bad">Add a form title.</div> : null}
              <textarea
                className="plain form-description"
                aria-label="Form description"
                rows={2}
                disabled={frozen || locked}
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
                    frozen={frozen}
                    invalid={q.id === invalidId}
                    readOnly={locked}
                    onMove={(delta) => move(i, i + delta)}
                    canMoveUp={i > 0}
                    canMoveDown={i < count - 1}
                    onDragStart={() => (dragging.current = q.id)}
                    onDragEnd={() => (dragging.current = null)}
                    onDropHere={() => dropOn(i)}
                  />
                ))}
              </div>
              {locked ? null : (
              <div className="q-rail">
                <button type="button" className="q-add" aria-label="Add question" title={full ? LIMIT_NOTE : 'Add question'} disabled={full || frozen} onClick={add}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
                {full ? <div className="rail-note">{LIMIT_NOTE}</div> : null}
              </div>
              )}
            </div>
          </div>
        ) : null}
        {leaving ? (
          <ConfirmDialog
            message={LEAVE_TEXT}
            confirmLabel="Leave"
            onConfirm={() => {
              setLeaving(false);
              navigate({ name: 'home' });
            }}
            onCancel={() => setLeaving(false)}
          />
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
