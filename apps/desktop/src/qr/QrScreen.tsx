// The QR window's content: window view (B3/B7) or fullscreen view (B4/B8).
// Rust decides the display and strategy; this only asks and follows `qr-fullscreen-changed`.
import type { ItemKind } from '@askfeedback/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  currentWindowLabel,
  onQrFullscreenChanged,
  qrExitFullscreen,
  qrFullscreen,
  type StrategyCode,
} from '../native/display.ts';
import { onQrUpdate } from '../native/qrSession.ts';
import { QrFullscreenView } from './QrFullscreenView.tsx';
import { QrWindowView } from './QrWindowView.tsx';

export interface QrScreenProps {
  kind: ItemKind;
  name: string;
  url: string;
}

export function QrScreen({ kind, name: initialName, url: initialUrl }: QrScreenProps) {
  // The host screen can rename the item or change the public address while this window is open.
  const [shown, setShown] = useState({ name: initialName, url: initialUrl });
  const { name, url } = shown;
  const [label] = useState(currentWindowLabel);
  const [fullscreen, setFullscreen] = useState(false);
  const [failedTried, setFailedTried] = useState<StrategyCode[] | null>(null);
  const [entering, setEntering] = useState(false);
  const enteringRef = useRef(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let live = true;
    onQrFullscreenChanged((e) => {
      if (e.label === label) setFullscreen(e.active);
    })
      .then((u) => (live ? (unlisten = u) : u()))
      .catch(() => {});
    return () => {
      live = false;
      unlisten?.();
    };
  }, [label]);

  // The request takes ~2.4 s (strategies, read-back). Until it answers the button is disabled and a second press is ignored.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let live = true;
    onQrUpdate((p) => {
      if (p?.label && p.label !== label) return;
      if (typeof p?.name !== 'string' || !p.name.trim() || !/^https?:\/\/[^\s]+$/.test(String(p.url))) return;
      setShown({ name: p.name.trim(), url: p.url });
    })
      .then((u) => (live ? (unlisten = u) : u()))
      .catch(() => {});
    return () => {
      live = false;
      unlisten?.();
    };
  }, [label]);

  const enter = useCallback(() => {
    if (enteringRef.current) return;
    enteringRef.current = true;
    setEntering(true);
    setFailedTried(null);
    qrFullscreen(label)
      .then((r) => {
        if (r.ok) setFullscreen(true);
        else setFailedTried(r.tried);
      })
      .catch(() => setFailedTried([]))
      .finally(() => {
        enteringRef.current = false;
        setEntering(false);
      });
  }, [label]);

  const exit = useCallback(() => {
    setFullscreen(false);
    qrExitFullscreen(label).catch(() => {});
  }, [label]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, exit]);

  return fullscreen ? (
    <QrFullscreenView kind={kind} name={name} url={url} onExit={exit} />
  ) : (
    <QrWindowView kind={kind} name={name} url={url} onFullscreen={enter} entering={entering} failedTried={failedTried} />
  );
}
