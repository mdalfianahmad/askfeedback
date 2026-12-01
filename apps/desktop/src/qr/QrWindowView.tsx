// QR window view (boards B3 class, B7 event).
import type { ItemKind } from '@askfeedback/shared';
import type { StrategyCode } from '../native/display.ts';
import { FAILED, WINDOW_HINT, displayUrl, headline, qrLabel, triedText } from './copy.ts';
import { QrCode } from './QrCode.tsx';
import './qr.css';

export interface QrWindowViewProps {
  kind: ItemKind;
  name: string;
  url: string;
  onFullscreen: () => void;
  /** True while a fullscreen request is in flight: the button is disabled. */
  entering?: boolean;
  /** Strategies tried when fullscreen failed (US-035-AC5); null when it has not failed. */
  failedTried?: StrategyCode[] | null;
}

export function QrWindowView({ kind, name, url, onFullscreen, entering, failedTried }: QrWindowViewProps) {
  return (
    <div className="qr-win">
      <div className="qr-win-body">
        <h1 className="qr-win-headline">{headline(kind)}</h1>
        <div className="qr-tile">
          <QrCode value={url} label={qrLabel(name)} className="qr-win-code" />
        </div>
        <div className="qr-win-meta">
          <div className="qr-win-name">{name}</div>
          <div className="qr-win-url">{displayUrl(url)}</div>
        </div>
      </div>
      <div className="qr-win-foot">
        <button type="button" className="qr-win-fullscreen" disabled={entering} onClick={onFullscreen}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
          Fullscreen
        </button>
        {failedTried ? (
          <div className="qr-win-failed" role="alert">
            <p>{FAILED}</p>
            {failedTried.length > 0 && <p>{triedText(failedTried)}</p>}
          </div>
        ) : (
          <div className="qr-win-hint">{WINDOW_HINT}</div>
        )}
      </div>
    </div>
  );
}
