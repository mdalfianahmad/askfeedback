// SC-3: Singapore time is fixed UTC+08:00 with no daylight saving.
// Plain arithmetic on UTC fields; never Intl time zones or toLocale*.

const SGT_OFFSET_MS = 8 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

interface SgtParts {
  year: number;
  month: number; // 0-11
  day: number;
  weekday: number; // 0 = Sunday
  hour: number; // 0-23
  minute: number;
  second: number;
}

function sgt(utcMs: number): SgtParts {
  if (!Number.isFinite(utcMs)) throw new RangeError('time must be finite UTC milliseconds');
  const d = new Date(utcMs + SGT_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

function clock(p: SgtParts, withSeconds: boolean): string {
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const suffix = p.hour < 12 ? 'am' : 'pm';
  const secs = withSeconds ? `:${pad2(p.second)}` : '';
  return `${h12}:${pad2(p.minute)}${secs} ${suffix}`;
}

/** `1 Dec 2026` */
export function formatDate(utcMs: number): string {
  const p = sgt(utcMs);
  return `${p.day} ${MONTHS[p.month]} ${p.year}`;
}

/** `Tue 1 Dec 2026` */
export function formatWeekdayDate(utcMs: number): string {
  const p = sgt(utcMs);
  return `${WEEKDAYS[p.weekday]} ${p.day} ${MONTHS[p.month]} ${p.year}`;
}

/** Host and phone time: `7:48 pm` */
export function formatTime(utcMs: number): string {
  return clock(sgt(utcMs), false);
}

/** Sheet Time column: `7:48:05 pm` */
export function formatSheetTime(utcMs: number): string {
  return clock(sgt(utcMs), true);
}

/** SC-4: the nth sitting of an item on a date. */
export function tabTitle(date: string, n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('sitting number must be an integer >= 1');
  return n === 1 ? date : `${date} (${n})`;
}
