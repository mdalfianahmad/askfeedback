// B11 form, B12 thank you, B14 not open, B18 submit failed (US-056 to US-061).
import { checkAnswers, cleanText, missingRequiredIds, requiredNotice, type FormQuestionData } from '@askfeedback/shared';
import { useEffect, useRef, useState } from 'react';
import { submit, type PublicItem } from '../lib/api.ts';
import { clearDraft, doneSitting, loadDraft, newDraft, rememberDone, saveDraft, type Answers, type Draft } from '../lib/draft.ts';
import { Banner, Icon, Shell } from '../ui.tsx';
import { Field } from './Field.tsx';
import { NotOpen } from './Notices.tsx';

const SHORT_MAX = 300;
const PARAGRAPH_MAX = 2000;

/** US-059-AC2, US-061-AC2: keep stored answers only for questions that still exist with the same type. */
function restore(draft: Draft | null, questions: readonly FormQuestionData[]): Answers {
  if (!draft) return {};
  const out: Answers = {};
  for (const q of questions) {
    const a = draft.answers[q.id];
    if (a === undefined || draft.types[q.id] !== q.type) continue;
    if (q.type === 'checkboxes') {
      if (Array.isArray(a)) out[q.id] = a.filter((v) => typeof v === 'string' && q.options.includes(v));
    } else if (typeof a === 'string') {
      if (q.type === 'multiple_choice') {
        if (q.options.includes(a)) out[q.id] = a;
      } else out[q.id] = a;
    }
  }
  return out;
}

interface Failure {
  message: string;
  technical?: string;
  changed?: boolean;
}

export function EventPage({ item, code, onReload }: { item: PublicItem; code: string; onReload: () => void }) {
  const form = item.form ?? { title: item.name, description: '', questions: [] };
  const questions = form.questions;
  const [initial] = useState(() => {
    const existing = loadDraft(code);
    const draft = existing ?? newDraft();
    return { submissionId: draft.submissionId, answers: restore(existing, questions) };
  });
  const submissionId = useRef(initial.submissionId);
  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [phase, setPhase] = useState<'form' | 'sending' | 'thanks' | 'closed'>(() =>
    !item.open ? 'closed' : item.sittingId !== null && doneSitting(code) === item.sittingId ? 'thanks' : 'form',
  );
  const [already, setAlready] = useState(phase === 'thanks');
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const sending = useRef(false);

  const persist = (next: Answers) =>
    saveDraft(code, { submissionId: submissionId.current, text: '', answers: next, types: Object.fromEntries(questions.map((q) => [q.id, q.type])) });

  // The draft exists from the moment the form shows, so a reload keeps the same submissionId.
  useEffect(() => {
    if (phase === 'form' || phase === 'sending') persist(answers);
  }, []);

  const setAnswer = (id: string, value: string | string[]) => {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    persist(next);
  };

  if (phase === 'closed') return <NotOpen kind="event" code={code} name={item.name} />;

  if (phase === 'thanks') {
    return (
      <Shell bar="Event feedback" kind="event" code={code}>
        <div className="center">
          <Icon name="check" />
          <h1 className="h1 ok">Thank you</h1>
          <p className="lead big">{already ? 'You already shared feedback for this session.' : `Your feedback for ${form.title} has been recorded.`}</p>
          <div className="grow" />
          {already ? (
            <a
              className="btn"
              href={window.location.pathname}
              onClick={(e) => {
                e.preventDefault();
                const next = newDraft();
                submissionId.current = next.submissionId;
                saveDraft(code, next);
                setAnswers({});
                setTried(false);
                setFailure(null);
                setAlready(false);
                setPhase('form');
              }}
            >
              Send another response
            </a>
          ) : (
            <div className="tech">You can close this page.</div>
          )}
        </div>
      </Shell>
    );
  }

  const missing = tried ? missingRequiredIds(questions, answers) : [];
  const busy = phase === 'sending';

  const send = async () => {
    if (sending.current) return;
    const absent = missingRequiredIds(questions, answers);
    setTried(true);
    if (absent.length > 0) {
      const el = document.getElementById(`q-${absent[0]}`);
      el?.scrollIntoView({ block: 'center' });
      el?.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true });
      return;
    }
    // Same shape the relay will check (US-056-AC4): every question, unanswered text is '' and unanswered checkboxes [].
    const body: Record<string, string | string[]> = {};
    for (const q of questions) {
      const a = answers[q.id];
      body[q.id] = q.type === 'checkboxes' ? q.options.filter((o) => Array.isArray(a) && a.includes(o)) : cleanText(typeof a === 'string' ? a : '');
    }
    const check = checkAnswers(questions, body);
    if (!check.ok) {
      setFailure({ message: "This can't be sent. Check your answers and try again." });
      return;
    }
    sending.current = true;
    setPhase('sending');
    setFailure(null);
    persist(answers);
    const result = await submit(code, { submissionId: submissionId.current, sittingId: item.sittingId, answers: body });
    sending.current = false;
    switch (result.kind) {
      case 'sent':
        clearDraft(code);
        if (item.sittingId !== null) rememberDone(code, item.sittingId);
        setAlready(false);
        setPhase('thanks');
        return;
      case 'closed':
        persist(answers);
        setPhase('closed');
        return;
      case 'changed':
        setFailure({ message: 'This form was updated. Load the new version to continue.', changed: true });
        break;
      case 'network':
        setFailure({ message: 'No connection. Your answers are still here. Tap Submit again when you are back online.' });
        break;
      case 'limited':
        setFailure({ message: "You're sending a lot. Wait a minute, then tap Submit again." });
        break;
      case 'server':
        setFailure({ message: 'No connection. Your answers are still here. Tap Submit again when you are back online.', technical: `Error: server returned ${result.status}` });
        break;
      default:
        setFailure({ message: result.kind === 'rejected' ? result.message : 'Try again.' });
    }
    persist(answers);
    setPhase('form');
  };

  return (
    <Shell bar="Event feedback" kind="event" code={code} roomy>
      <form
        className="stack wide"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {failure ? (
          failure.changed ? (
            <div className="banner" role="alert">
              <span>{failure.message}</span>
            </div>
          ) : (
            <Banner title="Not submitted.">{failure.message}</Banner>
          )
        ) : null}
        <section className="card head">
          <h1 className="h1 ok small">{form.title}</h1>
          {form.description !== '' ? <p className="desc">{form.description}</p> : null}
          <div className="req-note">* Required</div>
        </section>
        {questions.map((q) => (
          <Question key={q.id} q={q} value={answers[q.id]} missing={missing.includes(q.id)} onChange={(v) => setAnswer(q.id, v)} />
        ))}
        {failure?.changed ? (
          <button type="button" className="btn" onClick={onReload}>
            Load new version
          </button>
        ) : (
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Sending…' : failure ? 'Submit again' : 'Submit'}
          </button>
        )}
        {missing.length > 0 ? (
          <div className="notice center-text big" role="alert">
            {requiredNotice(missing.length)}
          </div>
        ) : null}
        {failure?.technical ? <div className="tech">{failure.technical}</div> : null}
      </form>
    </Shell>
  );
}

function Question({ q, value, missing, onChange }: { q: FormQuestionData; value: string | string[] | undefined; missing: boolean; onChange: (v: string | string[]) => void }) {
  const star = q.required ? (
    <>
      {' '}
      <span className="star" aria-hidden="true">
        *
      </span>
      <span className="sr"> (required)</span>
    </>
  ) : null;
  const err = missing ? (
    <div id={`e-${q.id}`} className="err">
      This question is required.
    </div>
  ) : null;

  if (q.type === 'short' || q.type === 'paragraph') {
    const para = q.type === 'paragraph';
    return (
      <section id={`q-${q.id}`} className={`card${missing ? ' bad' : ''}`}>
        <Field
          label={
            <>
              {q.text}
              {star}
            </>
          }
          value={typeof value === 'string' ? value : ''}
          onValue={onChange}
          max={para ? PARAGRAPH_MAX : SHORT_MAX}
          multiline={para}
          rows={5}
          placeholder="Your answer"
          counterFrom={0.8}
          invalid={missing}
          describedBy={missing ? `e-${q.id}` : undefined}
        />
        {err}
      </section>
    );
  }

  const multiple = q.type === 'checkboxes';
  const picked = multiple ? (Array.isArray(value) ? value : []) : typeof value === 'string' ? [value] : [];
  return (
    <section id={`q-${q.id}`} className={`card${missing ? ' bad' : ''}`}>
      <fieldset className="choices" aria-describedby={missing ? `e-${q.id}` : undefined}>
        <legend className="label">
          {q.text}
          {star}
        </legend>
        {!multiple ? <div className="hint">Pick one answer.</div> : null}
        {q.options.map((o) => (
          <label key={o} className="choice">
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={q.id}
              value={o}
              checked={picked.includes(o)}
              onChange={() => onChange(multiple ? (picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o]) : o)}
            />
            <span className={`mark ${multiple ? 'box' : 'dot'}`} aria-hidden="true">
              {multiple ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l5 5 9-10" />
                </svg>
              ) : null}
            </span>
            <span>{o}</span>
          </label>
        ))}
      </fieldset>
      {err}
    </section>
  );
}
