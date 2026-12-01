// A1 ranges with fixed row numbers (SC-8) and the SC-4 "next free (n)" tab title, shared by both drivers.
import type { SheetRow } from './driver.ts';

const TODO = (): never => {
  throw new Error('not implemented');
};

/** Sheet title quoted for an A1 range: 'It''s' . */
export function quoteTitle(_title: string): string {
  return TODO();
}

/** 1 → A, 26 → Z, 27 → AA. */
export function columnLetter(_n: number): string {
  return TODO();
}

/** Contiguous rows grouped into fixed ranges: `'1 Dec 2026'!A2:D4`. */
export function rowRanges(_title: string, _rows: SheetRow[]): { range: string; values: string[][] }[] {
  return TODO();
}

/** SC-4: `desired` if free, else the next free "<base> (n)". */
export function nextFreeTitle(_desired: string, _taken: ReadonlySet<string>): string {
  return TODO();
}
