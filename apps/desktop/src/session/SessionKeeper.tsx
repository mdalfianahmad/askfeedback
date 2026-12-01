// Mounted once in App: turns "what this laptop shows" (openSessions) into the keep-awake assertion (US-039),
// tells Rust whether a quit needs asking about (US-087-AC2) and asks when it does.
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { appQuit, keepAwakeSet, onQuitRequested, openSessionSet } from '../native/keepawake.ts';
import { onQrClosed } from '../native/qrSession.ts';
import { holdsOpenSession, openSessions, useOpenState } from './openSessions.ts';

export const QUIT_QUESTION = 'A session is still open. Phones can keep sending until someone stops it. Quit anyway?';

export function SessionKeeper() {
  const hold = holdsOpenSession(useOpenState());
  const [asking, setAsking] = useState(false);
  const last = useRef<boolean | null>(null);

  // Pushed only when it changes; a command that fails is not allowed to break a screen.
  useEffect(() => {
    if (last.current === hold) return;
    last.current = hold;
    keepAwakeSet(hold).catch(() => {});
    openSessionSet(hold).catch(() => {});
  }, [hold]);

  useEffect(() => {
    let live = true;
    const offs: Array<() => void> = [];
    const keep = (p: Promise<() => void>) =>
      p.then((u) => (live ? offs.push(u) : u())).catch(() => {});
    keep(onQrClosed((label) => openSessions.removeQr(label)));
    keep(
      onQuitRequested(() => {
        if (holdsOpenSession(openSessions.get())) setAsking(true);
        else appQuit().catch(() => {});
      }),
    );
    return () => {
      live = false;
      offs.forEach((u) => u());
    };
  }, []);

  return asking ? (
    <ConfirmDialog
      message={QUIT_QUESTION}
      confirmLabel="Quit"
      danger
      onConfirm={() => {
        setAsking(false);
        appQuit().catch(() => {});
      }}
      onCancel={() => setAsking(false)}
    />
  ) : null;
}
