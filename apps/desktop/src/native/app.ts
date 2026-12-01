// JS wrappers for Tauri calls. Components never call invoke directly (TESTING.md section 6).
import { getVersion } from '@tauri-apps/api/app';

export function appVersion(): Promise<string> {
  return getVersion();
}
