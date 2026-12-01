// Settings › Workspace (US-007, US-008, US-010). Status (S7) and App (S10) are labelled empty sections.
import { formatKey, maskKey } from '@askfeedback/shared';
import { useState } from 'react';
import { usePoller } from '../api/usePoller.ts';
import { Alert } from '../components/Alert.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useCopied } from '../components/useCopied.ts';
import { COPY } from '../copy.ts';
import { rotateKey } from '../session/rotate.ts';
import { errorText, useSession, type Notice } from '../session/Session.tsx';

export const STATUS_INTERVAL_MS = 10_000;

type Dialog = 'rotate' | 'disconnect' | null;

export function Settings() {
  const session = useSession();
  const { api, key, navigate } = session;
  // Revealed state lives in this component, so leaving Settings masks the key again (US-007-AC3).
  const [revealed, setRevealed] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [rotating, setRotating] = useState(false);
  const [rotated, setRotated] = useState<string | null>(null);
  const [savedRotated, setSavedRotated] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const keyCopy = useCopied();
  const rotatedCopy = useCopied();
  // SC-10: Settings status on open and every 10 s. US-008-AC7: Rotate needs a reachable relay.
  // Paused while a rotation is in flight, so no request carries the old key across the swap.
  const status = usePoller((signal) => api.status(signal), STATUS_INTERVAL_MS, !rotating);
  const reachable = status.ok === true;

  if (!key) return null;
  const shown = formatKey(key);

  const doRotate = async () => {
    setDialog(null);
    setNotice(null);
    setRotating(true);
    try {
      const r = await rotateKey(api);
      if (r.kind === 'rotated') {
        session.replaceKey(r.newKey);
        setRevealed(false);
        setSavedRotated(false);
        setRotated(r.newKey);
      } else if (r.kind === 'not_changed') {
        setNotice({ message: COPY.rotateNotChanged });
      } else if (r.kind === 'unknown') {
        setNotice({ message: COPY.unreachable, technical: r.error.message });
      }
    } catch (err) {
      setNotice({ message: COPY.rotateNotChanged, technical: `Credential store error: ${errorText(err)}` });
    } finally {
      setRotating(false);
    }
  };

  const doDisconnect = async () => {
    setDialog(null);
    try {
      await session.disconnect();
    } catch (err) {
      setNotice({ message: "This computer couldn't remove the saved key.", technical: `Credential store error: ${errorText(err)}` });
    }
  };

  return (
    <div className="page">
      <div className="page-inner settings">
        <button type="button" className="link-btn" onClick={() => navigate({ name: 'home' })}>
          Back to home
        </button>
        <h1 className="serif-title big">Settings</h1>

        <section className="card" aria-labelledby="ws-h">
          <h2 id="ws-h" className="section-title">
            Workspace
          </h2>
          {notice ? <Alert notice={notice} /> : null}
          {rotated ? (
            <div className="panel" data-testid="rotated-panel">
              <div className="body-text">{COPY.newKeyIntro}</div>
              <div className="key-box">
                <div className="key-text" data-testid="rotated-key">
                  {formatKey(rotated)}
                </div>
                <button type="button" className="btn-outline" onClick={() => void rotatedCopy.copy(formatKey(rotated))}>
                  {rotatedCopy.copied ? 'Copied' : 'Copy key'}
                </button>
              </div>
              <div className="muted small">{COPY.newKeyWarning}</div>
              <label className="check">
                <input type="checkbox" checked={savedRotated} onChange={(e) => setSavedRotated(e.target.checked)} />I have saved my key
              </label>
              <button type="button" className="btn-primary" disabled={!savedRotated} onClick={() => setRotated(null)}>
                Done
              </button>
            </div>
          ) : (
            <>
              <div className="field-label">Workspace key</div>
              <div className="key-box">
                <div className="key-text" data-testid="workspace-key">
                  {revealed ? shown : maskKey(key)}
                </div>
                <button type="button" className="btn-outline" onClick={() => setRevealed((r) => !r)}>
                  {revealed ? 'Hide' : 'Show'}
                </button>
                <button type="button" className="btn-outline" onClick={() => void keyCopy.copy(shown)}>
                  {keyCopy.copied ? 'Copied' : 'Copy key'}
                </button>
              </div>
              <div className="muted small">Use this key to connect another computer.</div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!reachable || rotating}
                  aria-describedby={!reachable ? 'rotate-offline' : undefined}
                  onClick={() => setDialog('rotate')}
                >
                  {rotating ? 'Rotating…' : 'Rotate key'}
                </button>
                <button type="button" className="btn-secondary danger" onClick={() => setDialog('disconnect')}>
                  Disconnect this computer
                </button>
              </div>
              {status.ok === false ? (
                <div id="rotate-offline" className="muted small">
                  {COPY.unreachable}
                </div>
              ) : null}
            </>
          )}
        </section>

        <section className="card" aria-labelledby="status-h">
          <h2 id="status-h" className="section-title">
            Status
          </h2>
        </section>

        <section className="card" aria-labelledby="app-h">
          <h2 id="app-h" className="section-title">
            App
          </h2>
        </section>
      </div>

      {dialog === 'rotate' ? <ConfirmDialog message={COPY.rotateConfirm} confirmLabel="Rotate key" onConfirm={doRotate} onCancel={() => setDialog(null)} /> : null}
      {dialog === 'disconnect' ? (
        <ConfirmDialog message={COPY.disconnectConfirm} confirmLabel="Disconnect" danger onConfirm={doDisconnect} onCancel={() => setDialog(null)} />
      ) : null}
    </div>
  );
}
