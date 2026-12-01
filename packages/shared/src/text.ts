// SC-7 text rules. Lengths count Unicode code points.

// Cc category except \n: C0 controls, DEL and C1 controls.
// eslint-disable-next-line no-control-regex
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

export function cleanText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_EXCEPT_NEWLINE, '')
    .trim()
    .replace(/\n{3,}/g, '\n\n');
}

export function textLength(s: string): number {
  return [...s].length;
}

/** US-014: item names are 1-80 code points after cleanItemName. */
export const ITEM_NAME_MAX = 80;

/** US-014: SC-7 cleaning, then every newline becomes a space. */
export function cleanItemName(input: string): string {
  return cleanText(input).replace(/\n/g, ' ');
}

/** SC-7 length check on cleaned text: which bound it breaks, or null. */
export function lengthProblem(cleaned: string, min: number, max: number): { rule: 'min' | 'max'; limit: number } | null {
  const n = textLength(cleaned);
  if (n < min) return { rule: 'min', limit: min };
  if (n > max) return { rule: 'max', limit: max };
  return null;
}

export interface ClipResult {
  /** The value to keep in the field: the typed text (not cleaned), cut to at most `max` cleaned code points. */
  text: string;
  /** Code points of the cleaned text (what the counter shows). */
  length: number;
  trimmed: boolean;
}

/**
 * US-052-AC1/AC2, US-056-AC3: the keystroke limit. The count is `textLength(cleanText(value))`, the
 * same number the relay checks. Over the limit, the longest code-point prefix that fits is kept.
 */
export function clipToLimit(value: string, max: number): ClipResult {
  const length = textLength(cleanText(value));
  if (length <= max) return { text: value, length, trimmed: false };
  const points = [...value];
  const fits = (n: number) => textLength(cleanText(points.slice(0, n).join(''))) <= max;
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  const text = points.slice(0, lo).join('');
  return { text, length: textLength(cleanText(text)), trimmed: true };
}
