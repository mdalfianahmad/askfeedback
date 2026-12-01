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
