// The only JS wrapper around the credential commands (US-004). The key never goes to Web Storage.

export function keyGet(): Promise<string | null> {
  return Promise.reject(new Error('not wired'));
}

export function keySet(_key: string): Promise<void> {
  return Promise.reject(new Error('not wired'));
}

export function keyDelete(): Promise<void> {
  return Promise.reject(new Error('not wired'));
}

/** US-008-AC4: the rotation's new key, saved before the request. */
export function keyPendingGet(): Promise<string | null> {
  return Promise.reject(new Error('not wired'));
}

export function keyPendingSet(_key: string): Promise<void> {
  return Promise.reject(new Error('not wired'));
}

export function keyPendingDelete(): Promise<void> {
  return Promise.reject(new Error('not wired'));
}
