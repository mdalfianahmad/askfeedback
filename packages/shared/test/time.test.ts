import { describe, expect, it } from 'vitest';
import { formatDate, formatSheetTime, formatTime, formatWeekdayDate, tabTitle } from '../src/index.ts';
import { TEST_NOW } from '../../../fixtures/index.ts';

const at = (iso: string) => Date.parse(iso);

describe('SC-3 time formats', () => {
  it('US-092-AC1: test clock 2026-12-01T11:30:00Z formats as 1 Dec 2026, 7:30 pm, Tue 1 Dec 2026', () => {
    expect(formatDate(TEST_NOW)).toBe('1 Dec 2026');
    expect(formatTime(TEST_NOW)).toBe('7:30 pm');
    expect(formatWeekdayDate(TEST_NOW)).toBe('Tue 1 Dec 2026');
  });

  it('US-092-AC1: sheet time keeps seconds: 11:48:05Z is 7:48:05 pm', () => {
    expect(formatSheetTime(at('2026-12-01T11:48:05Z'))).toBe('7:48:05 pm');
  });

  it('US-092-AC1: midnight SGT is 12:00 am and lands on the next SGT date', () => {
    const midnight = at('2026-11-30T16:00:00Z');
    expect(formatTime(midnight)).toBe('12:00 am');
    expect(formatDate(midnight)).toBe('1 Dec 2026');
    expect(formatSheetTime(midnight)).toBe('12:00:00 am');
  });

  it('US-092-AC1: noon SGT is 12:00 pm', () => {
    const noon = at('2026-12-01T04:00:00Z');
    expect(formatTime(noon)).toBe('12:00 pm');
    expect(formatSheetTime(noon)).toBe('12:00:00 pm');
  });

  it('US-092-AC1: edges around noon and midnight, minutes padded, hours not', () => {
    expect(formatTime(at('2026-12-01T03:59:00Z'))).toBe('11:59 am');
    expect(formatTime(at('2026-12-01T04:59:00Z'))).toBe('12:59 pm');
    expect(formatTime(at('2026-12-01T05:00:00Z'))).toBe('1:00 pm');
    expect(formatTime(at('2026-11-30T15:59:00Z'))).toBe('11:59 pm');
    expect(formatTime(at('2026-11-30T17:05:00Z'))).toBe('1:05 am');
    expect(formatSheetTime(at('2026-11-30T17:05:09Z'))).toBe('1:05:09 am');
  });

  it('US-092-AC1: date has no leading zero and uses SGT across month and year ends', () => {
    expect(formatDate(at('2026-11-08T02:00:00Z'))).toBe('8 Nov 2026');
    expect(formatDate(at('2026-12-31T15:59:59Z'))).toBe('31 Dec 2026');
    expect(formatDate(at('2026-12-31T16:00:00Z'))).toBe('1 Jan 2027');
    expect(formatWeekdayDate(at('2026-12-31T16:00:00Z'))).toBe('Fri 1 Jan 2027');
    expect(formatDate(at('2028-02-28T16:00:00Z'))).toBe('29 Feb 2028');
  });

  it('US-092-AC1: every month abbreviation and weekday is English three letters', () => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    months.forEach((m, i) => {
      expect(formatDate(Date.UTC(2026, i, 15, 4))).toBe(`15 ${m} 2026`);
    });
    // 30 Nov 2026 (Mon) .. 6 Dec 2026 (Sun), noon SGT
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    days.forEach((d, i) => {
      expect(formatWeekdayDate(Date.UTC(2026, 10, 30 + i, 4)).startsWith(`${d} `)).toBe(true);
    });
  });
});

describe('SC-4 tab title', () => {
  it('US-092-AC2: first sitting of the day is the bare date, the second gets (2)', () => {
    expect(tabTitle('1 Dec 2026', 1)).toBe('1 Dec 2026');
    expect(tabTitle('1 Dec 2026', 2)).toBe('1 Dec 2026 (2)');
    expect(tabTitle('1 Dec 2026', 11)).toBe('1 Dec 2026 (11)');
  });

  it('US-092-AC2: refuses a sitting number below 1 or not an integer', () => {
    expect(() => tabTitle('1 Dec 2026', 0)).toThrow();
    expect(() => tabTitle('1 Dec 2026', 1.5)).toThrow();
  });
});
