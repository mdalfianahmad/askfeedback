// Test helpers for the update banner and Settings › App: answers for the updater plugin's IPC commands
// (`plugin:updater|check`, `plugin:updater|download_and_install`) and `app_restart`. Not production code.
import type { HarnessOptions } from '../test/harness.tsx';

export const NEW_VERSION = '1.0.1';
export const UPDATE = { rid: 42, currentVersion: '9.9.9', version: NEW_VERSION, date: '2026-12-01T03:00:00Z', body: null, rawJson: {} };

export interface UpdaterFake {
  /** What the next check answers: an update, null (up to date), or an Error (thrown). */
  check: typeof UPDATE | null | Error;
  /** What download-and-install does: undefined resolves, an Error rejects, 'hang' never settles. */
  install?: Error | 'hang';
}

/** IPC answers for the harness `ipc` option. Unknown commands fall through to the harness. */
export function updaterIpc(fake: UpdaterFake): NonNullable<HarnessOptions['ipc']> {
  return (cmd) => {
    switch (cmd) {
      case 'plugin:updater|check':
        if (fake.check instanceof Error) throw fake.check;
        // The harness treats undefined as "not mine"; null is a real "no update" answer, which the default case also gives.
        return fake.check ?? undefined;
      case 'plugin:updater|download_and_install':
        if (fake.install === 'hang') return new Promise(() => {});
        if (fake.install instanceof Error) throw fake.install;
        return 'installed';
      default:
        return undefined;
    }
  };
}

export const BANNER_TEXT = `Version ${NEW_VERSION} is ready. Restart to update.`;
export const BLOCKED_TEXT = 'Finish or leave the live screen first.';
export const FAILED_TEXT = "The update couldn't be installed. You can keep using this version.";
