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
