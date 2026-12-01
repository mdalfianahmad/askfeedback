// What this laptop is showing: the open session on its live screen, and the QR windows it opened.
// Keep-awake (US-039) and the quit confirmation (US-087-AC2) both read it.
import { useSyncExternalStore } from 'react';

export interface OpenState {
  /** The item screen shown now, and whether its session is open. */
  screen: { itemId: string; open: boolean } | null;
  /** Items whose QR window this app opened and that is still open. */
  qr: ReadonlySet<string>;
  /** Items last seen with an open session. */
  openItems: ReadonlySet<string>;
}

const initial: OpenState = { screen: null, qr: new Set(), openItems: new Set() };
let state: OpenState = initial;
const listeners = new Set<() => void>();

function set(next: OpenState): void {
  state = next;
  for (const l of [...listeners]) l();
}

export const openSessions = {
  get: (): OpenState => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** An item screen mounts (open known later), updates, or unmounts (null). */
  setScreen(screen: { itemId: string; open: boolean } | null): void {
    const openItems = new Set(state.openItems);
    if (screen) (screen.open ? openItems.add(screen.itemId) : openItems.delete(screen.itemId));
    set({ ...state, screen, openItems });
  },
  addQr(itemId: string): void {
    if (state.qr.has(itemId)) return;
    set({ ...state, qr: new Set(state.qr).add(itemId) });
  },
  /** By window label (`qr-<itemId>`). */
  removeQr(label: string): void {
    const id = label.replace(/^qr-/, '');
    if (!state.qr.has(id)) return;
    const qr = new Set(state.qr);
    qr.delete(id);
    set({ ...state, qr });
  },
  clearQr(): void {
    if (state.qr.size) set({ ...state, qr: new Set() });
  },
  reset(): void {
    set(initial);
  },
};

/** True while this laptop shows an open session: its live screen, or a QR window of an item last seen open. */
export function holdsOpenSession(s: OpenState): boolean {
  return !!s.screen?.open || [...s.qr].some((id) => s.openItems.has(id));
}

export function useOpenState(): OpenState {
  return useSyncExternalStore(openSessions.subscribe, openSessions.get, openSessions.get);
}
