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

type Fixtures = { cspViolations: string[]; allowCspViolations: boolean };

export const test = base.extend<Fixtures>({
  allowCspViolations: [false, { option: true }],
  cspViolations: [
    async ({ page, allowCspViolations }, use) => {
      const fromConsole: string[] = [];
      page.on('console', (msg) => {
        const t = msg.text();
        if (/Content Security Policy|Refused to (execute|load|apply|connect)/i.test(t)) fromConsole.push(t);
      });
      await page.addInitScript(() => {
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (e) => {
          window.__cspViolations.push(`${e.effectiveDirective} blocked ${e.blockedURI || 'inline'}`);
        });
        // Mock Tauri IPC (the same contract @tauri-apps/api/mocks uses).
        window.__ipcCalls = [];
        const responses: Record<string, unknown> = { 'plugin:app|version': '0.1.0-e2e' };
        let cb = 0;
        Object.defineProperty(window, '__TAURI_INTERNALS__', {
          value: {
            invoke: async (cmd: string, args: unknown) => {
              window.__ipcCalls.push({ cmd, args });
              if (cmd in responses) return responses[cmd];
              throw new Error(`unmocked IPC command ${cmd}`);
            },
            transformCallback: () => ++cb,
            metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
          },
        });
      });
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
