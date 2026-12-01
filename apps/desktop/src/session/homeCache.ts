// The Home list cache (filled by S7's Home). In memory only; cleared on disconnect and on a 401 (US-010-AC1).
let cached: unknown = null;

export const homeCache = {
  get(): unknown {
    return cached;
  },
  set(value: unknown): void {
    cached = value;
  },
  clear(): void {
    cached = null;
  },
};
