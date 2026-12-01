// One question card (B5). Unselected: "n. text", asterisk, type, "k options". Selected: the editors.
import { clipToLimit, optionCountLabel } from '@askfeedback/shared';
import { TYPE_LABELS, TYPE_ORDER, isChoice, type DraftQuestion } from './formModel.ts';

export const TEXT_MISSING = 'Add the question text.';
export const QUESTION_MAX = 300;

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
}

export function QuestionCard({ q, n, selected, onSelect, onChange, onDuplicate, onDelete, canDuplicate, limitNote }: QuestionCardProps) {
  const empty = q.text.trim() === '';
  return (
    <div className={selected ? 'q-card q-card-selected' : 'q-card'} data-testid="question-card">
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
              value={q.text}
              onChange={(e) => onChange((x) => ({ ...x, text: clipToLimit(e.target.value, QUESTION_MAX).text }))}
            />
            {empty ? <div className="hint-bad">{TEXT_MISSING}</div> : null}
          </div>
          <div className="q-pills" role="group" aria-label="Answer type">
            {TYPE_ORDER.map((t) => (
              <button key={t} type="button" className="q-pill" aria-pressed={q.type === t}>
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          <div className="q-actions">
            <button type="button" className="q-link" disabled={!canDuplicate} title={limitNote} onClick={onDuplicate}>
              Duplicate
            </button>
            <button type="button" className="q-link q-delete" onClick={onDelete}>
              Delete
            </button>
            <button type="button" role="switch" aria-checked={q.required} className="q-switch">
              Required
              <span className="q-track" style={{ background: q.required ? '#146B3A' : '#B8A98F', justifyContent: q.required ? 'flex-end' : 'flex-start' }}>
                <span className="q-knob" />
              </span>
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="q-summary" onClick={onSelect}>
          <div className="q-line">
            {n}. {empty ? <span className="hint-bad">{TEXT_MISSING}</span> : q.text}
            {q.required ? <span className="q-star"> *</span> : null}
          </div>
          <div className="q-type">
            {TYPE_LABELS[q.type]}
            {isChoice(q.type) ? ` · ${optionCountLabel(q.options.length)}` : ''}
          </div>
        </button>
      )}
    </div>
  );
}
