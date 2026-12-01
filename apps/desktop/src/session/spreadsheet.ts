// US-031-AC3: the only links this app opens are Google spreadsheets.
import { openUrl } from '../native/opener.ts';

export const SHEET_PREFIX = 'https://docs.google.com/spreadsheets/';
export type OpenResult = 'opened' | 'refused';

/** True for exactly `https://docs.google.com/spreadsheets/…` with something after the slash. */
export function isSheetUrl(url: string): boolean {
  if (!url.startsWith(SHEET_PREFIX) || url.length === SHEET_PREFIX.length) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'docs.google.com' && u.username === '' && u.password === '' && u.pathname.startsWith('/spreadsheets/');
  } catch {
    return false;
  }
}

/** Opens a spreadsheet in the default browser; refuses (and logs the reason, never the link) anything else. */
export async function openSpreadsheet(url: string): Promise<OpenResult> {
  if (!isSheetUrl(url)) {
    console.warn('Refused to open a link that is not a Google spreadsheet.');
    return 'refused';
  }
  await openUrl(url);
  return 'opened';
}
