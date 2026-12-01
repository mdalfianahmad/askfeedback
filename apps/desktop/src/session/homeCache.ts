// The Home list cache (US-079). localStorage, never the key and never URLs. Cleared on disconnect and on a 401.
const KEY = 'home-cache';

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export const homeCache = {
  get(): unknown {
    try {
      const raw = store()?.getItem(KEY);
      return raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      return null;
    }
  },
  set(value: unknown): void {
    try {
      store()?.setItem(KEY, JSON.stringify(value));
    } catch {
      // Storage full or blocked: the cache is a convenience.
    }
  },
  clear(): void {
    try {
      store()?.removeItem(KEY);
    } catch {
      // nothing to clear
    }
  },
};
