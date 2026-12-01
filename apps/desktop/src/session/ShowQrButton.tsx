// Show QR code (US-033, US-034). Opens the item's QR window or focuses it, then keeps its name and address
// current while the window is open. Reused by the event live screen (S9).
import { itemUrl, type ItemKind } from '@askfeedback/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePoller } from '../api/usePoller.ts';
import { qrOpen } from '../native/display.ts';
import { qrUpdate } from '../native/qrSession.ts';
import { openSessions, useOpenState } from './openSessions.ts';
import { useSession } from './Session.tsx';

export const QR_FAILED = "Couldn't open the QR window. Check the connection and try again.";
export const QR_STATUS_INTERVAL_MS = 10_000;

export interface ShowQrButtonProps {
  itemId: string;
  kind: ItemKind;
  /** The item's current name (a rename reaches the open window within one poll). */
  name: string | null;
  code: string | null;
}

export function ShowQrButton({ itemId, kind, name, code }: ShowQrButtonProps) {
  const { api } = useSession();
  const windowOpen = useOpenState().qr.has(itemId);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef<string | null>(null);

  // The address comes from /api/status; while the window is open it is re-read every 10 s (US-034-AC3).
  const status = usePoller((signal) => api.status(signal), QR_STATUS_INTERVAL_MS, windowOpen);
  const base = status.data?.publicBaseUrl ?? null;

  useEffect(() => {
    if (!windowOpen || !name || !code || !base) return;
    const url = itemUrl(base, kind, code);
    const fingerprint = `${name}\n${url}`;
    if (sent.current === fingerprint) return;
    sent.current = fingerprint;
    qrUpdate(itemId, name, url).catch(() => {
      sent.current = null;
    });
  }, [windowOpen, name, code, base, kind, itemId]);
  useEffect(() => {
    if (!windowOpen) sent.current = null;
  }, [windowOpen]);

  const open = useCallback(async () => {
    if (!name || !code) return;
    setError(null);
    try {
      const { publicBaseUrl } = await api.status();
      const url = itemUrl(publicBaseUrl, kind, code);
      await qrOpen({ itemId, kind, name, url });
      sent.current = `${name}\n${url}`;
      openSessions.addQr(itemId);
    } catch {
      setError(QR_FAILED);
    }
  }, [api, itemId, kind, name, code]);

  return (
    <>
      <button type="button" className="session-btn qr-btn" disabled={!name || !code} onClick={() => void open()}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17v3" />
        </svg>
        Show QR code
      </button>
      {error ? (
        <div role="alert" className="hint-bad session-error">
          {error}
        </div>
      ) : null}
    </>
  );
}
