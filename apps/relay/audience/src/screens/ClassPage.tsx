// B9 ask, B10 sent, B13 not open, B16 send failed (US-051 to US-055).
import { cleanText } from '@askfeedback/shared';
import { useEffect, useRef, useState } from 'react';
import { submit, type PublicItem } from '../lib/api.ts';
import { clearDraft, loadDraft, newDraft, saveDraft } from '../lib/draft.ts';
import { Banner, Icon, Shell } from '../ui.tsx';
import { Field } from './Field.tsx';
import { NotOpen } from './Notices.tsx';

const MAX = 300;
const SAVE_DELAY_MS = 300;

interface Failure {
  message: string;
  title: string;
  technical?: string;
}

export function ClassPage({ item, code }: { item: PublicItem; code: string }) {
  const [initial] = useState(() => {
    const existing = loadDraft(code);
    const draft = existing ?? newDraft();
    if (existing === null && item.open) saveDraft(code, draft);
    return draft;
  });
  const submissionId = useRef(initial.submissionId);
  const [text, setText] = useState(initial.text);
  const [phase, setPhase] = useState<'compose' | 'sending' | 'sent' | 'closed'>(item.open ? 'compose' : 'closed');
  const [failure, setFailure] = useState<Failure | null>(null);
  const sending = useRef(false);
  const latest = useRef(text);
  latest.current = text;

  const persist = () => saveDraft(code, { submissionId: submissionId.current, text: latest.current, answers: {}, types: {} });

  // US-055-AC3: saved 300 ms after each change (each change restarts the wait).
  useEffect(() => {
    if (phase === 'sent' || !item.open) return;
    const t = setTimeout(persist, SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [text, phase]);
  useEffect(() => {
    const flush = () => {
      if (phase !== 'sent' && item.open) persist();
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [phase]);

  if (phase === 'closed') return <NotOpen kind="class" code={code} name={item.name} />;

  if (phase === 'sent') {
    return (
      <Shell bar="Class Q&A" kind="class" code={code}>
        <div className="center">
          <Icon name="check" />
          <h1 className="h1 ok">Question sent</h1>
          <p className="lead big">The host can see it now. Your question stays anonymous.</p>
          <div className="grow" />
          <button
            type="button"
            className="btn"
            onClick={() => {
              const next = newDraft();
              submissionId.current = next.submissionId;
              saveDraft(code, next);
              setText('');
              setFailure(null);
              setPhase('compose');
            }}
          >
            Ask another question
          </button>
        </div>
      </Shell>
    );
  }

  const cleaned = cleanText(text);
  const busy = phase === 'sending';

  const send = async () => {
    if (sending.current || cleaned === '') return;
    sending.current = true;
    setPhase('sending');
    setFailure(null);
    persist();
    const result = await submit(code, { submissionId: submissionId.current, sittingId: item.sittingId, text: cleaned });
    sending.current = false;
    switch (result.kind) {
      case 'sent':
        clearDraft(code);
        setPhase('sent');
        return;
      case 'closed':
        persist();
        setPhase('closed');
        return;
      case 'network':
        setFailure({ title: 'Not sent.', message: 'No connection. Your question is still here. Tap Send again when you are back online.' });
        break;
      case 'limited':
        setFailure({ title: 'Not sent.', message: "You're sending a lot. Wait a minute, then tap Send again." });
        break;
      case 'server':
        setFailure({ title: 'Not sent.', message: 'No connection. Your question is still here. Tap Send again when you are back online.', technical: `Error: server returned ${result.status}` });
        break;
      default:
        setFailure({ title: 'Not sent.', message: result.kind === 'rejected' ? result.message : 'Try again.' });
    }
    persist();
    setPhase('compose');
  };

  return (
    <Shell bar="Class Q&A" kind="class" code={code}>
      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {failure ? (
          <>
            <h1 className="sr">{item.name}</h1>
            <Banner title={failure.title}>{failure.message}</Banner>
          </>
        ) : (
          <div className="stack tight">
            <h1 className="h1 ok small">{item.name}</h1>
            <p className="lead">Ask your question. The host sees it right away. No name needed.</p>
          </div>
        )}
        <Field
          label="Your question"
          value={text}
          onValue={setText}
          max={MAX}
          multiline
          rows={7}
          placeholder="Type here"
          hint={failure ? '' : 'Keep it to one question.'}
          counterFrom={0}
        />
        <div className="grow" />
        <button type="submit" className="btn" disabled={cleaned === '' || busy}>
          {busy ? 'Sending…' : failure ? 'Send again' : 'Send question'}
        </button>
        {failure?.technical ? <div className="tech">{failure.technical}</div> : null}
      </form>
    </Shell>
  );
}
