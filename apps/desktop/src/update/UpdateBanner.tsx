// Update banner (US-082-AC2/AC3/AC4): on Home, and in Settings › App after Check for updates.
import { useId } from 'react';
import { Alert } from '../components/Alert.tsx';
import { UPDATE_COPY } from './copy.ts';
import { useUpdate } from './UpdateProvider.tsx';

export function UpdateBanner() {
  const { phase, dismissed, blocked, install, later } = useUpdate();
  const blockedId = useId();

  if (phase.kind === 'failed') {
    return (
      <div className="update-failed">
        <Alert notice={{ message: UPDATE_COPY.failed, technical: UPDATE_COPY.technical(phase.detail) }} />
      </div>
    );
  }
  if (phase.kind === 'none' || (phase.kind === 'available' && dismissed)) return null;

  const installing = phase.kind === 'installing';
  return (
    <div role="status" className="banner banner-amber update-banner" data-banner="update">
      <div className="banner-main">
        <span>{UPDATE_COPY.ready(phase.update.version)}</span>
        <span className="row-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={blocked || installing}
            aria-describedby={blocked ? blockedId : undefined}
            onClick={install}
          >
            {installing ? UPDATE_COPY.installing : UPDATE_COPY.restartNow}
          </button>
          {installing ? null : (
            <button type="button" className="btn-secondary" onClick={later}>
              {UPDATE_COPY.later}
            </button>
          )}
        </span>
      </div>
      {blocked ? (
        <div id={blockedId} className="muted small">
          {UPDATE_COPY.blocked}
        </div>
      ) : null}
    </div>
  );
}
