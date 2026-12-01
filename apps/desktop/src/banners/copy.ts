// Banner and degraded-state texts (US-077, US-078). Plural and time rules come from packages/shared.
import { formatTime, savedAnswers } from '@askfeedback/shared';

export const NEEDS_CONNECTION = 'Needs a connection to the server.';
export const SHEET_MISSING = "This spreadsheet can't be found in Google Drive. New answers are saved on the server.";

export function unreachableText(lastOkAt: number | null): string {
  return lastOkAt === null ? "Can't reach the server. Retrying…" : `Can't reach the server. Retrying… Last updated ${formatTime(lastOkAt)}.`;
}

export function googleBannerText(state: string, pending: number): string | null {
  if (state === 'degraded') return `Google Sheets isn't accepting answers right now. ${savedAnswers(pending)} saved on the server and will be written automatically.`;
  if (state === 'needs_reconnect') return `Google access has stopped working. ${savedAnswers(pending)} saved on the server. Ask the app owner to reconnect Google (setup guide, part F).`;
  return null;
}
