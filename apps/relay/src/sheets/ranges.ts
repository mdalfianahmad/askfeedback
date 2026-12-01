// A1 ranges with fixed row numbers (SC-8) and the SC-4 "next free (n)" tab title, shared by both drivers.
import type { SheetRow } from './driver.ts';

/** Sheet title quoted for an A1 range: 'It''s' . */
export function quoteTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

/** 1 → A, 26 → Z, 27 → AA. */
export function columnLetter(n: number): string {
  let out = '';
  let k = n;
  while (k > 0) {
    const r = (k - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    k = Math.floor((k - 1) / 26);
  }
  return out;
}

const range = (title: string, first: number, last: number, width: number) =>
  `${quoteTitle(title)}!A${first}:${columnLetter(Math.max(width, 1))}${last}`;

/**
 * Rows sorted by row number and grouped into runs of consecutive rows, each written to its own
 * fixed range: `'1 Dec 2026'!A2:D4`. Google never chooses the row.
 */
export function rowRanges(title: string, rows: SheetRow[]): { range: string; values: string[][] }[] {
  const sorted = [...rows].sort((a, b) => a.rowNumber - b.rowNumber);
  const out: { range: string; values: string[][] }[] = [];
  let run: SheetRow[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const width = Math.max(...run.map((r) => r.values.length));
    out.push({ range: range(title, run[0]!.rowNumber, run.at(-1)!.rowNumber, width), values: run.map((r) => r.values) });
    run = [];
  };
  for (const r of sorted) {
    if (run.length > 0 && r.rowNumber !== run.at(-1)!.rowNumber + 1) flush();
    run.push(r);
  }
  flush();
  return out;
}

const NUMBERED = /^(.*) \((\d+)\)$/;

/**
 * SC-4: `desired` if no tab has that title, else the next free "<base> (n)". A desired title that
 * is already numbered keeps counting from its number: "1 Dec 2026 (2)" taken gives "(3)" or later.
 */
export function nextFreeTitle(desired: string, taken: ReadonlySet<string>): string {
  if (!taken.has(desired)) return desired;
  const m = NUMBERED.exec(desired);
  const base = m ? m[1]! : desired;
  let n = m ? Number(m[2]) + 1 : 2;
  while (taken.has(`${base} (${n})`)) n += 1;
  return `${base} (${n})`;
}
