// One question card (B5). Unselected: "n. text", asterisk, type, "k options". Selected: the editors.
import { cleanText, clipToLimit, hasDuplicateOptions, optionCountLabel } from '@askfeedback/shared';
import { OPTIONS_MAX, OPTION_MAX, TYPE_LABELS, TYPE_ORDER, isChoice, switchType, type DraftQuestion } from './formModel.ts';

export const TEXT_MISSING = 'Add the question text.';
export const QUESTION_MAX = 300;
export const OPTIONS_DUPLICATE = 'Each option must be different.';

export interface QuestionCardProps {
  q: DraftQuestion;
  n: number;
  selected: boolean;
  onSelect: () => void;
  onChange: (fn: (q: DraftQuestion) => DraftQuestion) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  canDuplicate: boolean;
  limitNote: string | undefined;
  /** Move up / down (US-042); null where the move is not possible. */
  onMove: (delta: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDropHere: () => void;
  /** Stale form: nothing can be edited until the latest form is loaded. */
  frozen?: boolean;
  /** Start refused this question (US-021-AC5). */
  invalid?: boolean;
  /** Locked view (a session is open): summary and options, nothing to click. */
  readOnly?: boolean;
}

export function QuestionCard({ q, n, selected, onSelect, onChange, onDuplicate, onDelete, canDuplicate, limitNote, onMove, canMoveUp, canMoveDown, onDragStart, onDragEnd, onDropHere, frozen = false, readOnly = false, invalid = false }: QuestionCardProps) {
  const empty = cleanText(q.text) === '';
  const dup = isChoice(q.type) && hasDuplicateOptions(q.options);
  if (readOnly) {
    return (
      <div className="q-card" data-testid="question-card">
        <div className="q-summary q-readonly">
          <div className="q-line">
            {n}. {empty ? <span className="hint-bad">{TEXT_MISSING}</span> : q.text}
            {q.required ? <span className="q-star"> *</span> : null}
          </div>
          <div className="q-type">
            {TYPE_LABELS[q.type]}
            {isChoice(q.type) ? ` · ${optionCountLabel(q.options.length)}` : ''}
          </div>
          {isChoice(q.type) ? (
            <ul className="q-readonly-options">
              {q.options.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <div
      className={(selected ? 'q-card q-card-selected' : 'q-card') + (invalid ? ' q-card-invalid' : '')}
      data-testid="question-card"
      data-invalid={invalid ? 'true' : undefined}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!frozen) onDropHere();
      }}
    >
      <button
        type="button"
        className="q-handle"
        aria-label="Drag to reorder"
        draggable={!frozen}
        disabled={frozen}
        onDragStart={(e) => {
          e.dataTransfer?.setData('text/plain', q.id);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
          onDragStart();
        }}
        onDragEnd={onDragEnd}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#8a7d68" aria-hidden="true">
          <circle cx="9" cy="6" r="1.8" /><circle cx="15" cy="6" r="1.8" /><circle cx="9" cy="12" r="1.8" /><circle cx="15" cy="12" r="1.8" /><circle cx="9" cy="18" r="1.8" /><circle cx="15" cy="18" r="1.8" />
        </svg>
      </button>
      {selected ? (
        <div className="q-editor">
          <div className="q-text-field">
            <label className="q-label" htmlFor={`qt-${q.id}`}>
              Question {n}
            </label>
            <input
              id={`qt-${q.id}`}
              className="plain q-text"
              aria-label="Question text"
              disabled={frozen}
              value={q.text}
              onChange={(e) => onChange((x) => ({ ...x, text: clipToLimit(e.target.value, QUESTION_MAX).text }))}
            />
            {empty ? <div className="hint-bad">{TEXT_MISSING}</div> : null}
          </div>
          <div className="q-pills" role="group" aria-label="Answer type">
            {TYPE_ORDER.map((t) => (
              <button key={t} type="button" className="q-pill" disabled={frozen} aria-pressed={q.type === t} onClick={() => onChange((x) => switchType(x, t))}>
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          {q.type === 'short' || q.type === 'paragraph' ? (
            <input className="q-sample" disabled aria-label="Sample answer" value={q.type === 'short' ? 'Short answer text' : 'Long answer text'} readOnly style={{ width: q.type === 'short' ? '55%' : '85%' }} />
          ) : (
            <div className="q-options">
              {q.options.map((o, i) => (
                <div className="q-option" key={i}>
                  <span className={q.type === 'multiple_choice' ? 'q-mark q-mark-round' : 'q-mark'} />
                  <input
                    className="plain q-option-text"
                    aria-label="Option text"
                    disabled={frozen}
                    value={o}
                    onChange={(e) => onChange((x) => ({ ...x, options: x.options.map((y, j) => (j === i ? clipToLimit(e.target.value, OPTION_MAX).text : y)) }))}
                  />
                  <button type="button" className="q-remove" aria-label="Remove option" disabled={frozen} onClick={() => onChange((x) => ({ ...x, options: x.options.filter((_, j) => j !== i) }))}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#645C53" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              ))}
              {dup ? <div className="hint-bad">{OPTIONS_DUPLICATE}</div> : null}
              <button
                type="button"
                className="q-add-option"
                disabled={frozen || q.options.length >= OPTIONS_MAX}
                onClick={() => onChange((x) => ({ ...x, options: [...x.options, `Option ${x.options.length + 1}`] }))}
              >
                + Add option
              </button>
            </div>
          )}
          <div className="q-actions">
            <button type="button" className="q-link" disabled={frozen || !canMoveUp} onClick={() => onMove(-1)}>
              Move up
            </button>
            <button type="button" className="q-link" disabled={frozen || !canMoveDown} onClick={() => onMove(1)}>
              Move down
            </button>
            <button type="button" className="q-link" disabled={frozen || !canDuplicate} title={limitNote} onClick={onDuplicate}>
              Duplicate
            </button>
            <button type="button" className="q-link q-delete" disabled={frozen} onClick={onDelete}>
              Delete
            </button>
            <button type="button" role="switch" aria-checked={q.required} className="q-switch" disabled={frozen} onClick={() => onChange((x) => ({ ...x, required: !x.required }))}>
              Required
              <span className="q-track" style={{ background: q.required ? '#146B3A' : '#B8A98F', justifyContent: q.required ? 'flex-end' : 'flex-start' }}>
                <span className="q-knob" />
              </span>
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="q-summary" disabled={frozen} onClick={onSelect}>
          <div className="q-line">
            {n}. {empty ? <span className="hint-bad">{TEXT_MISSING}</span> : q.text}
            {q.required ? <span className="q-star"> *</span> : null}
          </div>
          <div className="q-type">
            {TYPE_LABELS[q.type]}
            {isChoice(q.type) ? ` · ${optionCountLabel(q.options.length)}` : ''}
          </div>
          {dup ? <div className="hint-bad">{OPTIONS_DUPLICATE}</div> : null}
        </button>
      )}
    </div>
  );
}
