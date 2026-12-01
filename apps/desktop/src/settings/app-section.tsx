// Settings › App (US-082-AC5): version and Check for updates.
import { useEffect, useState } from 'react';
import { Alert } from '../components/Alert.tsx';
import { appVersion } from '../native/app.ts';
import { errorText } from '../session/Session.tsx';
import { UpdateBanner } from '../update/UpdateBanner.tsx';
import { UPDATE_COPY } from '../update/copy.ts';
import { useUpdate } from '../update/UpdateProvider.tsx';

type Result = { kind: 'up-to-date' } | { kind: 'failed'; detail: string } | null;

export function AppSection() {
  const { checkNow } = useUpdate();
  const [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<Result>(null);

  useEffect(() => {
    let live = true;
    appVersion()
      .then((v) => live && setVersion(v))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const check = async () => {
    if (checking) return;
    setChecking(true);
    setResult(null);
    try {
      const r = await checkNow();
      setResult(r === 'up-to-date' ? { kind: 'up-to-date' } : null);
    } catch (err) {
      setResult({ kind: 'failed', detail: errorText(err) });
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="card" aria-labelledby="app-h">
      <h2 id="app-h" className="section-title">
        App
      </h2>
      <div className="body-text">{version ? `Version ${version}` : ' '}</div>
      <div className="row-actions">
        <button type="button" className="btn-secondary" disabled={checking} onClick={() => void check()}>
          {checking ? UPDATE_COPY.checking : UPDATE_COPY.check}
        </button>
      </div>
      {result?.kind === 'up-to-date' ? <div className="muted small">{UPDATE_COPY.upToDate}</div> : null}
      {result?.kind === 'failed' ? <Alert notice={{ message: UPDATE_COPY.checkFailed, technical: UPDATE_COPY.technical(result.detail) }} /> : null}
      <UpdateBanner />
    </section>
  );
}
