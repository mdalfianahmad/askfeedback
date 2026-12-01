// What the app knows about the relay: reachable or not (from any screen's poll), the last good time, and the
// Google state. Banners and disabled controls read it. Screens report into it; S8/S9 live screens do the same
// with `reportGoogle` from their live feed.
import { redactKeys } from '@askfeedback/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NetworkError, type StatusResponse } from '../api/client.ts';
import type { PollState } from '../api/usePoller.ts';
import { useSession, RELAY_URL } from '../session/Session.tsx';
import { Banner } from './Banner.tsx';
import { NEEDS_CONNECTION, googleBannerText, unreachableText } from './copy.ts';

export interface GoogleInfo {
  state: string;
  pendingWrites: number;
  lastSuccessAt: string | null;
}

export interface Connectivity {
  /** False after a failed poll, until the next success. Unknown counts as reachable. */
  reachable: boolean;
  lastOkAt: number | null;
  /** "Error: <reason> from <relay host>" of the last failed poll. */
  failure: string | null;
  google: GoogleInfo | null;
  reportOk(): void;
  reportFail(err: unknown): void;
  reportGoogle(g: GoogleInfo): void;
  /** `title` for a control that needs the server, or undefined when it may work. */
  needsServer: string | undefined;
}

const Ctx = createContext<Connectivity | null>(null);

export function useConnectivity(): Connectivity {
  const c = useContext(Ctx);
  if (!c) throw new Error('useConnectivity outside ConnectivityProvider');
  return c;
}

const host = (() => {
  try {
    return new URL(RELAY_URL).host;
  } catch {
    return RELAY_URL;
  }
})();

function describe(err: unknown): string {
  if (err instanceof NetworkError) return redactKeys(err.message);
  const reason = err instanceof Error && err.message ? err.message : 'no response';
  return redactKeys(`Error: ${reason} from ${host}`);
}

export function googleFromStatus(s: StatusResponse): GoogleInfo {
  return { state: s.google.state, pendingWrites: s.pendingWrites, lastSuccessAt: s.google.lastSuccessAt };
}

export function ConnectivityProvider({ children }: { children: ReactNode }) {
  const { key } = useSession();
  const [reachable, setReachable] = useState(true);
  const [lastOkAt, setLastOkAt] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [google, setGoogle] = useState<GoogleInfo | null>(null);

  // Disconnect or a 401: forget everything about the old connection.
  useEffect(() => {
    if (key === null) {
      setReachable(true);
      setLastOkAt(null);
      setFailure(null);
      setGoogle(null);
    }
  }, [key]);

  const reportOk = useCallback(() => {
    setReachable(true);
    setFailure(null);
    setLastOkAt(Date.now());
  }, []);
  const reportFail = useCallback((err: unknown) => {
    setReachable(false);
    setFailure(describe(err));
  }, []);
  const reportGoogle = useCallback((g: GoogleInfo) => setGoogle(g), []);

  const value = useMemo<Connectivity>(
    () => ({ reachable, lastOkAt, failure, google, reportOk, reportFail, reportGoogle, needsServer: reachable ? undefined : NEEDS_CONNECTION }),
    [reachable, lastOkAt, failure, google, reportOk, reportFail, reportGoogle],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Feed a screen's poll into the connectivity state. */
export function useReportPoll(poll: PollState<unknown>): void {
  const { reportOk, reportFail } = useConnectivity();
  useEffect(() => {
    if (poll.ok === true) reportOk();
  }, [poll.ok, poll.data, reportOk]);
  useEffect(() => {
    if (poll.ok === false) reportFail(poll.error);
  }, [poll.ok, poll.error, reportFail]);
}

/** The banners, once, at the top of every screen that has a key (US-077, US-078). */
export function StatusBanners() {
  const { reachable, lastOkAt, failure, google } = useConnectivity();
  const google_text = google ? googleBannerText(google.state, google.pendingWrites) : null;
  if (reachable && !google_text) return null;
  return (
    <div className="banner-bar">
      {!reachable ? (
        <Banner variant="brick" details={failure}>
          {unreachableText(lastOkAt)}
        </Banner>
      ) : null}
      {google_text ? <Banner variant="amber">{google_text}</Banner> : null}
    </div>
  );
}
