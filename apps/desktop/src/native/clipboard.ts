// Clipboard through tauri-plugin-clipboard-manager (no browser clipboard API).
import { invoke } from '@tauri-apps/api/core';

export function copyText(text: string): Promise<void> {
  return invoke<void>('plugin:clipboard-manager|write_text', { text });
}
