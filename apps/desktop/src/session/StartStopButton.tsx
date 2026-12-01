// Start / Stop session (US-020-AC4/AC5, US-022-AC5, US-077-AC2). Reused by the event live screen (S9).
import { useRef, useState } from 'react';
import { ApiError, NetworkError } from '../api/client.ts';
import { useConnectivity } from '../banners/Connectivity.tsx';
import { errorText, useSession } from './Session.tsx';
import { startSession, stopSession, type Sitting } from './sessionApi.ts';

export const START_FAILED = "Couldn't start the session. Check the connection and try again.";
export const STOP_FAILED = "Couldn't stop the session. Check the connection and try again.";

export interface StartStopButtonProps {
  itemId: string;
  open: boolean;
  /** Start answered (also when the sitting was already open). */
  onStarted?: (sitting: Sitting) => void;
  /** Stop answered. */
  onStopped?: () => void;
}

type Phase = 'idle' | 'starting' | 'stopping';

function failure(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof NetworkError) return fallback;
  return err instanceof Error && err.message ? errorText(err) : fallback;
}

export function StartStopButton({ itemId, open, onStarted, onStopped }: StartStopButtonProps) {
  const { api } = useSession();
  const { needsServer } = useConnectivity();
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const run = async (next: Exclude<Phase, 'idle'>) => {
    if (busy.current) return;
    busy.current = true;
    setPhase(next);
    setError(null);
    try {
      if (next === 'starting') onStarted?.(await startSession(api, itemId));
      else {
        await stopSession(api, itemId);
        onStopped?.();
      }
    } catch (err) {
      setError(failure(err, next === 'starting' ? START_FAILED : STOP_FAILED));
    } finally {
      busy.current = false;
      setPhase('idle');
    }
  };

  const label = phase === 'starting' ? 'Starting…' : phase === 'stopping' ? 'Stopping…' : open ? 'Stop session' : 'Start session';
  const isStop = open && phase !== 'starting';
  return (
    <>
      <button
        type="button"
        className="session-btn"
        disabled={phase !== 'idle' || !!needsServer}
        title={needsServer}
        style={{
          border: `2px solid ${isStop ? '#792619' : '#146B3A'}`,
          background: isStop ? 'transparent' : '#146B3A',
          color: isStop ? '#792619' : '#fff',
        }}
        onClick={() => void run(open ? 'stopping' : 'starting')}
      >
        {phase === 'idle' ? (
          open ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#792619" aria-hidden="true">
              <rect x="5" y="5" width="14" height="14" rx="1" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
              <path d="M7 4l13 8-13 8z" />
            </svg>
          )
        ) : null}
        {label}
      </button>
      {error ? (
        <div role="alert" className="hint-bad session-error">
          {error}
        </div>
      ) : null}
    </>
  );
}
