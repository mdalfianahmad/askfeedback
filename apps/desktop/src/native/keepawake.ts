// Keep-awake and quit commands (src-tauri/src/keepawake.rs and quit.rs).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/** US-039: hold (true) or release (false) the display assertion. */
export function keepAwakeSet(on: boolean): Promise<void> {
  return invoke<void>('keepawake_set', { on });
}

/** US-087-AC2: tell Rust whether this laptop shows an open session, so a quit can be held back. */
export function openSessionSet(open: boolean): Promise<void> {
  return invoke<void>('open_session_set', { open });
}

/** The host confirmed the quit. */
export function appQuit(): Promise<void> {
  return invoke<void>('app_quit');
}

/** Rust held a user-initiated quit back because a session is open. */
export function onQuitRequested(cb: () => void): Promise<() => void> {
  return listen('quit-requested', () => cb());
}
