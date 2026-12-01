// Clipboard through tauri-plugin-clipboard-manager (no browser clipboard API).

export function copyText(_text: string): Promise<void> {
  return Promise.reject(new Error('not wired'));
}
