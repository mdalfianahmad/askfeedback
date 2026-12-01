// Main-window chip while a QR window is fullscreen (US-037-AC3): "QR fullscreen on <display> · Exit".
// Exit goes through Rust and never focuses the QR window. S8 places it on the item screens.
import { useEffect, useState } from 'react';
import { onQrFullscreenChanged, qrExitFullscreen } from '../native/display.ts';
import './qr.css';

export function QrFullscreenChip() {
  const [active, setActive] = useState<Array<{ label: string; monitorName: string }>>([]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let live = true;
    onQrFullscreenChanged((e) => {
      setActive((list) => {
        const rest = list.filter((a) => a.label !== e.label);
        return e.active ? [...rest, { label: e.label, monitorName: e.monitorName ?? 'your display' }] : rest;
      });
    })
      .then((u) => (live ? (unlisten = u) : u()))
      .catch(() => {});
    return () => {
      live = false;
      unlisten?.();
    };
  }, []);

  return (
    <>
      {active.map((a) => (
        <div className="qr-chip" key={a.label}>
          <span>QR fullscreen on {a.monitorName} · </span>
          <button type="button" onClick={() => qrExitFullscreen(a.label).catch(() => {})}>
            Exit
          </button>
        </div>
      ))}
    </>
  );
}
