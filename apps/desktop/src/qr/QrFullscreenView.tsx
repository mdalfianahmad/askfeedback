// QR fullscreen view (boards B4 class, B8 event).
import type { ItemKind } from '@askfeedback/shared';
import { EXIT_LABEL, FULLSCREEN_HINT, eyebrow, headline, qrLabel } from './copy.ts';
import { QrCode } from './QrCode.tsx';
import './qr.css';

export interface QrFullscreenViewProps {
  kind: ItemKind;
  name: string;
  url: string;
  onExit: () => void;
}

export function QrFullscreenView({ kind, name, url, onExit }: QrFullscreenViewProps) {
  return (
    <div className="qr-fs">
      <div className="qr-fs-text">
        <div className="qr-fs-eyebrow">{eyebrow(kind)}</div>
        <h1 className="qr-fs-headline">{headline(kind)}</h1>
        <div className="qr-fs-name">{name}</div>
        <div className="qr-fs-hint">{FULLSCREEN_HINT}</div>
      </div>
      <div className="qr-tile">
        <QrCode value={url} label={qrLabel(name)} className="qr-fs-code" />
      </div>
      <button type="button" className="qr-fs-exit" onClick={onExit}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
        {EXIT_LABEL}
      </button>
    </div>
  );
}
