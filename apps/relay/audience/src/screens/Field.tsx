import { useId } from 'react';
import { Counter } from '../ui.tsx';
import { useLimited } from '../lib/useLimited.ts';

interface Props {
  label: React.ReactNode;
  value: string;
  onValue: (next: string) => void;
  max: number;
  multiline: boolean;
  rows?: number;
  placeholder: string;
  hint?: string;
  /** The counter shows from this share of the limit (US-056-AC3); 0 shows it always (US-051-AC1). */
  counterFrom: number;
  id?: string;
  describedBy?: string;
  invalid?: boolean;
  autoFocus?: boolean;
}

/** One text field with the US-052 limit rules: textarea or input, label, hint, counter and the trimmed notice. */
export function Field(p: Props) {
  const auto = useId();
  const id = p.id ?? auto;
  const { notice, length, handlers } = useLimited(p.value, p.onValue, p.max);
  const common = {
    id,
    value: p.value,
    placeholder: p.placeholder,
    'aria-invalid': p.invalid || undefined,
    'aria-describedby': [p.describedBy, notice ? `${id}-notice` : undefined].filter(Boolean).join(' ') || undefined,
    autoComplete: 'off',
    ...handlers,
  };
  const showCounter = length >= p.counterFrom * p.max || p.counterFrom === 0;
  return (
    <div className="field">
      <label htmlFor={id} className="label">
        {p.label}
      </label>
      {p.multiline ? <textarea {...common} rows={p.rows ?? 5} className="input" /> : <input {...common} type="text" className="input" />}
      {p.hint !== undefined || showCounter ? (
        <div className="row">
          <span className="hint">{p.hint ?? ''}</span>
          {showCounter ? <Counter n={length} max={p.max} /> : null}
        </div>
      ) : null}
      {notice ? (
        <div id={`${id}-notice`} className="notice" role="status">
          {notice}
        </div>
      ) : null}
    </div>
  );
}
