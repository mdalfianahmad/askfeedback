// Tauri opener plugin, called with `invoke` like the clipboard plugin (no JS plugin package). The capability
// scopes it to https://docs.google.com/spreadsheets/* as a second line of defence behind `openSpreadsheet`.
import { invoke } from '@tauri-apps/api/core';

export function openUrl(url: string): Promise<void> {
  return invoke<void>('plugin:opener|open_url', { url });
}
