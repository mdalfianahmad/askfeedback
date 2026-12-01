// App updates (US-082). Checks at launch and every 6 hours; never downloads or installs on its own. Restart now
// installs and restarts, and is refused while a live screen, a QR window or a fullscreen QR is open.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onQrFullscreenChanged } from '../native/display.ts';
import { onQrClosed } from '../native/qrSession.ts';
import { useOpenState } from '../session/openSessions.ts';
import { errorText } from '../session/Session.tsx';
import { appRestart, updateCheck, updateDownloadAndInstall, type AvailableUpdate } from './native.ts';

export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export type UpdatePhase =
  | { kind: 'none' }
  | { kind: 'available'; update: AvailableUpdate }
  | { kind: 'installing'; update: AvailableUpdate }
  | { kind: 'failed'; detail: string };

export interface UpdateState {
  phase: UpdatePhase;
  /** The host pressed Later; the banner stays hidden until the next check from Settings or a newer version. */
  dismissed: boolean;
  /** A live screen, a QR window or a fullscreen QR is open: Restart now is disabled (US-082-AC3). */
  blocked: boolean;
  /** Settings › App: check now. Rejects when the check fails; shows the banner again when an update is found. */
  checkNow: () => Promise<'up-to-date' | 'available'>;
  /** Restart now. Does nothing while blocked or already installing. */
  install: () => void;
  later: () => void;
}

const Ctx = createContext<UpdateState | null>(null);

/** Labels of QR windows that are fullscreen now. */
function useFullscreenQr(): number {
  const [labels, setLabels] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    const offs: Array<() => void> = [];
    const keep = (p: Promise<() => void>) =>
      p.then((u) => (live ? offs.push(u) : u())).catch(() => {});
    const drop = (label: string) =>
      setLabels((s) => {
        if (!s.has(label)) return s;
        const next = new Set(s);
        next.delete(label);
        return next;
      });
    keep(onQrFullscreenChanged((e) => (e.active ? setLabels((s) => new Set(s).add(e.label)) : drop(e.label))));
    keep(onQrClosed(drop));
    return () => {
      live = false;
      for (const off of offs) off();
    };
  }, []);
  return labels.size;
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<UpdatePhase>({ kind: 'none' });
  const [dismissed, setDismissed] = useState(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const open = useOpenState();
  const fullscreen = useFullscreenQr();
  const blocked = open.screen !== null || open.qr.size > 0 || fullscreen > 0;
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;

  /** Applies a check result. An install in progress is never replaced. */
  const apply = useCallback((found: AvailableUpdate | null, fromHost: boolean) => {
    if (phaseRef.current.kind === 'installing') return;
    const before = phaseRef.current;
    if (found) {
      const newer = before.kind !== 'available' || before.update.version !== found.version;
      setPhase({ kind: 'available', update: found });
      if (fromHost || newer) setDismissed(false);
    } else if (before.kind === 'available') {
      setPhase({ kind: 'none' });
    }
  }, []);

  // US-082-AC1: at launch, then every 6 hours. A failed background check stays quiet.
  useEffect(() => {
    let live = true;
    const run = () =>
      updateCheck()
        .then((u) => live && apply(u, false))
        .catch(() => {});
    void run();
    const timer = setInterval(() => void run(), CHECK_INTERVAL_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [apply]);

  const checkNow = useCallback(async () => {
    const u = await updateCheck();
    apply(u, true);
    return u ? ('available' as const) : ('up-to-date' as const);
  }, [apply]);

  const install = useCallback(() => {
    const p = phaseRef.current;
    if (p.kind !== 'available' || blockedRef.current) return;
    setPhase({ kind: 'installing', update: p.update });
    void (async () => {
      try {
        await updateDownloadAndInstall(p.update.rid);
        await appRestart();
      } catch (err) {
        // US-082-AC4: the app carries on with this version.
        setPhase({ kind: 'failed', detail: errorText(err) });
      }
    })();
  }, []);

  const later = useCallback(() => setDismissed(true), []);

  const value = useMemo<UpdateState>(() => ({ phase, dismissed, blocked, checkNow, install, later }), [phase, dismissed, blocked, checkNow, install, later]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUpdate(): UpdateState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUpdate outside UpdateProvider');
  return v;
}
