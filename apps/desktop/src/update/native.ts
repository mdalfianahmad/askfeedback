// Updater plugin and restart, called with `invoke` like the other plugins (no JS plugin package; TESTING.md section 6).
// The plugin's HTTP and signature check run in Rust, so the webview needs no new API and the CSP is unchanged.
import { Channel, invoke } from '@tauri-apps/api/core';

/** What `plugin:updater|check` answers when a newer signed version is listed in latest.json. */
export interface AvailableUpdate {
  /** Rust resource id of the pending update; download-and-install takes it. */
  rid: number;
  version: string;
  currentVersion: string;
}

/** Reads latest.json (tauri.conf.json plugins.updater.endpoints). Resolves null when this version is current. */
export async function updateCheck(): Promise<AvailableUpdate | null> {
  return (await invoke<AvailableUpdate | null>('plugin:updater|check', {})) ?? null;
}

/** Downloads, checks the signature against the public key in the app, and installs. Called only from Restart now. */
export function updateDownloadAndInstall(rid: number): Promise<void> {
  return invoke<void>('plugin:updater|download_and_install', { rid, onEvent: new Channel<unknown>() });
}

/** Starts the installed version (src-tauri/src/quit.rs `app_restart`). */
export function appRestart(): Promise<void> {
  return invoke<void>('app_restart');
}
