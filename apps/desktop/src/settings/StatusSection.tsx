// Settings › Status (US-078-AC4): Server, Google, waiting writes, last successful write.
import { formatDate, formatTime } from '@askfeedback/shared';
import { useEffect } from 'react';
import type { StatusResponse } from '../api/client.ts';
import type { PollState } from '../api/usePoller.ts';
import { googleFromStatus, useConnectivity } from '../banners/Connectivity.tsx';

export const GOOGLE_STATE_TEXT: Record<string, string> = {
  ok: 'Working',
  degraded: 'Not accepting answers',
  needs_reconnect: 'Needs reconnecting',
  fake: 'Test mode, no Google',
};

export function StatusSection({ status }: { status: PollState<StatusResponse> }) {
  const { reportGoogle } = useConnectivity();
  useEffect(() => {
    if (status.ok && status.data) reportGoogle(googleFromStatus(status.data));
  }, [status.ok, status.data, reportGoogle]);

  const s = status.data;
  const last = s?.google.lastSuccessAt ? Date.parse(s.google.lastSuccessAt) : NaN;
  const server = status.ok === null ? 'Checking…' : status.ok ? 'Connected' : "Can't reach";
  return (
    <section className="card" aria-labelledby="status-h">
      <h2 id="status-h" className="section-title">
        Status
      </h2>
      <dl className="status-list">
        <dt>Server</dt>
        <dd>{server}</dd>
        <dt>Google</dt>
        <dd>{status.ok && s ? (GOOGLE_STATE_TEXT[s.google.state] ?? s.google.state) : '—'}</dd>
        <dt>Answers waiting to be written</dt>
        <dd>{status.ok && s ? String(s.pendingWrites) : '—'}</dd>
        <dt>Last successful write</dt>
        <dd>{status.ok && s ? (Number.isNaN(last) ? 'None yet' : `${formatDate(last)}, ${formatTime(last)}`) : '—'}</dd>
      </dl>
    </section>
  );
}
