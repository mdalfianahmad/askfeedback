import { test as base, expect } from '@playwright/test';

/**
 * Desktop suite fixtures.
 * - Tauri IPC is mocked before any page script runs (the app reads window.__TAURI_INTERNALS__).
 * - Every CSP violation (securitypolicyviolation event or console report) fails the test (US-084-AC3).
 */
export interface IpcCall {
  cmd: string;
  args: unknown;
}

declare global {
  interface Window {
    __cspViolations: string[];
    __ipcCalls: IpcCall[];
  }
}

type Fixtures = { cspViolations: string[]; allowCspViolations: boolean; storedKey: string | null };

export const test = base.extend<Fixtures>({
  allowCspViolations: [false, { option: true }],
  /** The key the mocked credential store holds at launch (null: none). */
  storedKey: [null, { option: true }],
  cspViolations: [
    async ({ page, allowCspViolations, storedKey }, use) => {
      const fromConsole: string[] = [];
      page.on('console', (msg) => {
        const t = msg.text();
        if (/Content Security Policy|Refused to (execute|load|apply|connect)/i.test(t)) fromConsole.push(t);
      });
      await page.addInitScript((initialKey: string | null) => {
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (e) => {
          window.__cspViolations.push(`${e.effectiveDirective} blocked ${e.blockedURI || 'inline'}`);
        });
        // Mock Tauri IPC (the same contract @tauri-apps/api/mocks uses).
        window.__ipcCalls = [];
        const responses: Record<string, unknown> = { 'plugin:app|version': '0.1.0-e2e' };
        // Mocked OS credential store (US-004): a closure, never Web Storage.
        const creds = new Map<string, string>();
        if (initialKey) creds.set('workspace-key', initialKey);
        const credential: Record<string, (a: { key?: string }) => unknown> = {
          key_get: () => creds.get('workspace-key') ?? null,
          key_set: (a) => void creds.set('workspace-key', a.key!),
          key_delete: () => void creds.delete('workspace-key'),
          key_pending_get: () => creds.get('workspace-key-pending') ?? null,
          key_pending_set: (a) => void creds.set('workspace-key-pending', a.key!),
          key_pending_delete: () => void creds.delete('workspace-key-pending'),
          'plugin:clipboard-manager|write_text': () => null,
          qr_close_all: () => null,
          // S8: host screens call these; the e2e suite has no real window or power assertion.
          qr_open: () => 'qr-e2e',
          qr_update: () => null,
          qr_close: () => null,
          keepawake_set: () => null,
          open_session_set: () => null,
          app_quit: () => null,
          'plugin:opener|open_url': () => null,
        };
        let cb = 0;
        Object.defineProperty(window, '__TAURI_INTERNALS__', {
          value: {
            invoke: async (cmd: string, args: unknown) => {
              window.__ipcCalls.push({ cmd, args });
              if (cmd in responses) return responses[cmd];
              if (cmd in credential) return credential[cmd]!((args ?? {}) as { key?: string });
              throw new Error(`unmocked IPC command ${cmd}`);
            },
            transformCallback: () => ++cb,
            metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
          },
        });
      }, storedKey);
      const violations: string[] = [];
      await use(violations);
      const inPage = page.isClosed() ? [] : await page.evaluate(() => window.__cspViolations ?? []).catch(() => []);
      violations.push(...inPage, ...fromConsole);
      if (!allowCspViolations) expect(violations, 'CSP violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
