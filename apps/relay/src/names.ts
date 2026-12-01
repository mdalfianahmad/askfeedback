// US-014 item names: SC-7 cleaning (from packages/shared), newlines become spaces, 1-80 code points.
import { cleanText, textLength } from '@askfeedback/shared';

export const NAME_MAX = 80;

/** The stored form of a name, or null when it breaks the US-014 length rule. */
export function cleanItemName(raw: string): string | null {
  const name = cleanText(raw).replace(/\n/g, ' ');
  const n = textLength(name);
  return n >= 1 && n <= NAME_MAX ? name : null;
}

/** Case-insensitive name key used for NAME_TAKEN comparisons (Unicode-aware). */
export const nameKey = (name: string) => name.toLowerCase();
