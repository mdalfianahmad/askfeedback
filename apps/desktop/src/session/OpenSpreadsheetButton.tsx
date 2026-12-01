// Open spreadsheet (US-031). Reused by the event live screen (S9).
import { useState } from 'react';
import { useConnectivity } from '../banners/Connectivity.tsx';
import { openSpreadsheet } from './spreadsheet.ts';

export const SHEET_PENDING = 'Spreadsheet being created…';
export const SHEET_RECONNECT = 'Google access has stopped working. Ask the app owner to reconnect Google.';
export const SHEET_GONE = "This spreadsheet can't be found in Google Drive.";

export interface OpenSpreadsheetButtonProps {
  item: { spreadsheetUrl: string | null; spreadsheetState: 'pending' | 'ready' | 'missing' } | null | undefined;
}

export function OpenSpreadsheetButton({ item }: OpenSpreadsheetButtonProps) {
  const { google } = useConnectivity();
  const [failed, setFailed] = useState(false);
  const url = item?.spreadsheetUrl ?? null;
  const reason = google?.state === 'needs_reconnect' ? SHEET_RECONNECT : item?.spreadsheetState === 'missing' ? SHEET_GONE : undefined;
  const pending = !url && !reason;
  return (
    <button
      type="button"
      className="session-btn sheet-btn"
      disabled={pending || !!reason || !item}
      title={reason}
      aria-invalid={failed || undefined}
      onClick={() => {
        if (!url) return;
        setFailed(false);
        openSpreadsheet(url).then(
          (r) => setFailed(r === 'refused'),
          () => setFailed(true),
        );
      }}
    >
      {pending && item ? SHEET_PENDING : 'Open spreadsheet'}
    </button>
  );
}
