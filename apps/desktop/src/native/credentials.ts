// The only JS wrapper around the credential commands (US-004). The key never goes to Web Storage.
import { invoke } from '@tauri-apps/api/core';

export function keyGet(): Promise<string | null> {
  return invoke<string | null>('key_get');
}

export function keySet(key: string): Promise<void> {
  return invoke<void>('key_set', { key });
}

export function keyDelete(): Promise<void> {
  return invoke<void>('key_delete');
}

/** US-008-AC4: the rotation's new key, saved before the request. */
export function keyPendingGet(): Promise<string | null> {
  return invoke<string | null>('key_pending_get');
}

export function keyPendingSet(key: string): Promise<void> {
  return invoke<void>('key_pending_set', { key });
}

export function keyPendingDelete(): Promise<void> {
  return invoke<void>('key_pending_delete');
}
