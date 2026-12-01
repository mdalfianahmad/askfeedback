// B0 Connect: "I have a key" (US-002, US-003) and "Start a new workspace" (US-001, US-011-AC3).
import { formatKey, generateKey, keyFieldInput } from '@askfeedback/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, NetworkError } from '../api/client.ts';
import { Alert } from '../components/Alert.tsx';
import { useCopied } from '../components/useCopied.ts';
import { COPY } from '../copy.ts';
import { errorText, useSession, type Notice } from '../session/Session.tsx';

export const BAD_CHAR_MS = 3000;

type Tab = 'join' | 'new';

function noticeFor(err: unknown, host: string): Notice {
  if (err instanceof NetworkError) return { message: COPY.unreachable, technical: err.message };
  if (err instanceof ApiError) {
    if (err.status === 401) return { message: COPY.keyNotFound };
    if (err.status === 429) return { message: COPY.rateLimited };
    if (err.code === 'WORKSPACE_EXISTS') return { message: COPY.workspaceExists };
    return { message: err.message, technical: `Error: ${err.status} ${err.code} from ${host}` };
  }
  return { message: COPY.unreachable, technical: `Error: ${errorText(err)}` };
}

export function Connect() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>('join');
  const [notice, setNotice] = useState<Notice | null>(session.notice);
  // US-001-AC6: the generated key survives tab switches (the panel unmounts) until Start. Memory only.
  const newKey = useRef<string | null>(null);

  const pick = (t: Tab) => {
    setTab(t);
    setNotice(null);
  };

  return (
    <div className="connect-page">
      <div className="connect-card">
        <div className="connect-head">
          <span className="eyebrow">FIRST LAUNCH</span>
          <h1 className="serif-title">Connect this computer</h1>
          <div className="muted lead">
            Your classes, events, questions and spreadsheets live online. A workspace key links this computer to them. No account or password.
          </div>
        </div>

        <div role="tablist" className="tabs">
          <button role="tab" type="button" aria-selected={tab === 'join'} onClick={() => pick('join')}>
            I have a key
          </button>
          <button role="tab" type="button" aria-selected={tab === 'new'} onClick={() => pick('new')}>
            Start a new workspace
          </button>
        </div>

        {tab === 'join' ? (
          <JoinPanel notice={notice} setNotice={setNotice} />
        ) : (
          <NewPanel
            keyRef={newKey}
            notice={notice}
            setNotice={setNotice}
            onExists={(n) => {
              setTab('join');
              setNotice(n);
            }}
          />
        )}

        <div className="connect-foot muted">
          <span>Connected later? Settings, Workspace.</span>
        </div>
      </div>
    </div>
  );
}

interface PanelProps {
  notice: Notice | null;
  setNotice: (n: Notice | null) => void;
}

function JoinPanel({ notice, setNotice }: PanelProps) {
  const session = useSession();
  const [value, setValue] = useState('');
  const [badChar, setBadChar] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const badTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(badTimer.current), []);

  const field = keyFieldInput(value);
  const keyError = notice?.message === COPY.keyNotFound;

  const onChange = (raw: string) => {
    const next = keyFieldInput(raw);
    setValue(next.display);
    if (keyError) setNotice(null);
    if (next.rejected) {
      setBadChar(true);
      clearTimeout(badTimer.current);
      badTimer.current = setTimeout(() => setBadChar(false), BAD_CHAR_MS);
    }
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (inFlight.current || !field.complete) return;
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await session.api.verifyKey(field.normalised);
    } catch (err) {
      setNotice(noticeFor(err, session.api.host));
      inFlight.current = false;
      setBusy(false);
      return;
    }
    try {
      await session.connect(field.normalised);
    } catch (err) {
      setNotice({ message: COPY.keyUnreadable, technical: `Credential store error: ${errorText(err)}` });
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={submit} noValidate>
      {notice && !keyError ? <Alert notice={notice} /> : null}
      <label htmlFor="wk" className="field-label">
        Workspace key
      </label>
      <input
        id="wk"
        className={keyError ? 'key bad' : 'key'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="XXXX-XXXX-XXXX-XXXX"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-invalid={keyError}
        aria-describedby="wk-help"
      />
      {keyError ? <Alert notice={notice!} /> : null}
      {badChar ? (
        <div className="hint-bad" aria-live="polite">
          {COPY.badChar}
        </div>
      ) : null}
      <div id="wk-help" className="muted small">
        {COPY.keyHelper}
      </div>
      <button type="submit" className="btn-primary big" disabled={busy || !field.complete} aria-busy={busy}>
        {busy ? 'Connecting…' : 'Connect'}
      </button>
    </form>
  );
}

function NewPanel({ keyRef, notice, setNotice, onExists }: PanelProps & { keyRef: { current: string | null }; onExists: (n: Notice) => void }) {
  const session = useSession();
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const inFlight = useRef(false);
  const { copied, copy } = useCopied();

  const create = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    keyRef.current ??= generateKey();
    const key = keyRef.current;
    try {
      await session.api.createWorkspace(key);
      setCreated(key);
    } catch (err) {
      const n = noticeFor(err, session.api.host);
      if (err instanceof ApiError && err.code === 'WORKSPACE_EXISTS') onExists(n);
      else setNotice(n);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const start = async () => {
    if (!created || !saved) return;
    try {
      await session.connect(created);
    } catch (err) {
      setNotice({ message: COPY.keyUnreadable, technical: `Credential store error: ${errorText(err)}` });
    }
  };

  if (!created) {
    return (
      <div className="panel">
        {notice ? <Alert notice={notice} /> : null}
        <div className="body-text">{COPY.createIntro}</div>
        <button type="button" className="btn-primary big" onClick={create} disabled={busy} aria-busy={busy}>
          {busy ? 'Creating…' : 'Create workspace'}
        </button>
      </div>
    );
  }

  const shown = formatKey(created);
  return (
    <div className="panel">
      {notice ? <Alert notice={notice} /> : null}
      <div className="body-text">{COPY.newKeyIntro}</div>
      <div className="key-box">
        <div className="key-text" data-testid="new-key">
          {shown}
        </div>
        <button type="button" className="btn-outline" onClick={() => void copy(shown)}>
          {copied ? 'Copied' : 'Copy key'}
        </button>
      </div>
      <div className="muted small">{COPY.newKeyWarning}</div>
      <label className="check">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I have saved my key
      </label>
      <button type="button" className="btn-primary big" disabled={!saved} onClick={start}>
        Start
      </button>
    </div>
  );
}
