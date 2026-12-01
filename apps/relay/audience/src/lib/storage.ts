// Storage can throw (private windows, blocked site data) or be missing: every access is wrapped and the app works without it.
type Area = 'localStorage' | 'sessionStorage';

export function readItem(area: Area, key: string): string | null {
  try {
    return window[area].getItem(key);
  } catch {
    return null;
  }
}

export function writeItem(area: Area, key: string, value: string): void {
  try {
    window[area].setItem(key, value);
  } catch {
    /* storage full or blocked: the page still works, the draft just is not kept */
  }
}

export function removeItem(area: Area, key: string): void {
  try {
    window[area].removeItem(key);
  } catch {
    /* nothing to remove */
  }
}
