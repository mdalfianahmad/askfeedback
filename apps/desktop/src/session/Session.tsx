// Session: the key in memory, the current route, and the one global 401 handler (US-009).
import { redactKeys } from '@askfeedback/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createApi, type Api, type ApiError } from '../api/client.ts';
import { stopAllPollers } from '../api/poller.ts';
import { COPY } from '../copy.ts';
import { keyDelete, keyGet, keyPendingGet, keySet } from '../native/credentials.ts';
import { closeQrWindows } from '../native/windows.ts';
import type { Route } from '../router.ts';
import { homeCache } from './homeCache.ts';
import { settlePending, settlePendingAtLaunch } from './rotate.ts';

export const RELAY_URL: string = import.meta.env.VITE_RELAY_URL || 'http://localhost:8787';

export interface Notice {
  message: string;
  technical?: string;
}

export interface Session {
  route: Route;
  navigate(route: Route): void;
  api: Api;
  /** The key in memory (normalised), or null. Never written to Web Storage, files or URLs. */
  key: string | null;
  /** Shown on Connect (US-004-AC4, US-009-AC1). */
  notice: Notice | null;
  /** Store the key (US-004) and open Home. */
  connect(key: string): Promise<void>;
  /** Use a key already committed to the store (rotation). */
  replaceKey(key: string): void;
  /** US-010: delete the key and the Home cache; no relay call. */
  disconnect(): Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}

export function errorText(err: unknown): string {
  return redactKeys(err instanceof Error ? err.message : String(err));
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<Route>({ name: 'loading' });
  const [key, setKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const keyRef = useRef<string | null>(null);
  const handling401 = useRef(false);

  const useKey = useCallback((k: string | null) => {
    keyRef.current = k;
    setKey(k);
  }, []);

  const toConnect = useCallback(
    (n: Notice | null) => {
      useKey(null);
      homeCache.clear();
      setNotice(n);
      setRoute({ name: 'connect' });
    },
    [useKey],
  );

  const apiRef = useRef<Api | null>(null);

  // US-009-AC1: one handler for every 401 KEY_INVALID on a stored-key call. Idempotent while it runs.
  // It ignores a 401 for a key that is no longer current (a rotation committed meanwhile), and with a
  // pending rotation key it verifies that key first (US-008-AC5) instead of disconnecting.
  const onUnauthorized = useCallback(
    (err: ApiError, sentKey: string) => {
      if (err.code !== 'KEY_INVALID') return;
      if (handling401.current || keyRef.current === null || sentKey !== keyRef.current) return;
      handling401.current = true;
      void (async () => {
        try {
          let pending: string | null = null;
          try {
            pending = await keyPendingGet();
          } catch {
            pending = null;
          }
          let unsettled = false;
          if (pending && pending !== sentKey && apiRef.current) {
            const r = await settlePending(apiRef.current, pending);
            if (r === 'committed') {
              if (keyRef.current === sentKey) useKey(pending);
              return;
            }
            unsettled = r === 'unsettled';
          }
          if (keyRef.current !== sentKey) return;
          // The store may already hold a newer key (rotation committed, memory not yet updated).
          let stored: string | null = null;
          try {
            stored = await keyGet();
          } catch {
            stored = null;
          }
          if (stored && stored !== sentKey) {
            useKey(stored);
            return;
          }
          stopAllPollers();
          toConnect({ message: COPY.keyRotatedElsewhere });
          // With a rotation whose result is still unknown, keep both entries for the next launch to settle.
          await Promise.allSettled(unsettled ? [closeQrWindows()] : [keyDelete(), closeQrWindows()]);
        } finally {
          handling401.current = false;
        }
      })();
    },
    [toConnect, useKey],
  );

  const api = useMemo(() => createApi({ baseUrl: RELAY_URL, getKey: () => keyRef.current, onUnauthorized }), [onUnauthorized]);
  apiRef.current = api;

  // US-087-AC3: Home when a key is stored, Connect otherwise. US-004-AC4: a store error shows Connect.
  useEffect(() => {
    let live = true;
    (async () => {
      let stored: string | null;
      try {
        stored = await keyGet();
      } catch (err) {
        if (live) toConnect({ message: COPY.keyUnreadable, technical: `Credential store error: ${errorText(err)}` });
        return;
      }
      const current = await settlePendingAtLaunch(api, stored);
      if (!live) return;
      if (current) {
        useKey(current);
        setRoute({ name: 'home' });
      } else {
        toConnect(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [api, toConnect, useKey]);

  const value = useMemo<Session>(
    () => ({
      route,
      navigate: (r) => {
        if (r.name !== 'connect') setNotice(null);
        setRoute(r);
      },
      api,
      key,
      notice,
      async connect(k) {
        await keySet(k);
        useKey(k);
        setNotice(null);
        setRoute({ name: 'home' });
      },
      replaceKey: useKey,
      async disconnect() {
        stopAllPollers();
        await keyDelete();
        toConnect(null);
      },
    }),
    [route, api, key, notice, useKey, toConnect],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
