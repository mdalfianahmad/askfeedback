import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './fixtures.ts';

const repo = join(import.meta.dirname, '..', '..');
const tauriCsp = JSON.parse(readFileSync(join(repo, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8')).app.security.csp as Record<
  string,
  string
>;
// The version line is on Home, which needs a stored key.
test.use({ storedKey: 'K7QM4TX9WR2D8HNB' });

const serialized = Object.entries(tauriCsp)
  .map(([k, v]) => `${k} ${v}`)
  .join('; ');

test('US-084-AC1: the production build renders the placeholder with mocked Tauri IPC', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
  await expect(page.getByTestId('app-version')).toHaveText('Version 0.1.0-e2e');
  const calls = await page.evaluate(() => window.__ipcCalls.map((c) => c.cmd));
  expect(calls).toContain('plugin:app|version');
  // production build: hashed bundle, no Vite client
  expect(requested.some((u) => /\/assets\/index-[\w-]+\.js$/.test(u))).toBe(true);
  expect(requested.filter((u) => u.includes('/@vite/') || u.includes('/src/'))).toEqual([]);
});

test('US-084-AC1: fonts are bundled: DM Sans and Libre Baskerville load from the app, never from Google', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
  const loaded = await page.evaluate(async () => ({
    dm: (await document.fonts.load('400 16px "DM Sans"', 'Ask')).length,
    lb: (await document.fonts.load('700 40px "Libre Baskerville"', 'Ask')).length,
    body: getComputedStyle(document.body).fontFamily,
    h1: getComputedStyle(document.querySelector('h1')!).fontFamily,
  }));
  expect(loaded.dm).toBeGreaterThan(0);
  expect(loaded.lb).toBeGreaterThan(0);
  expect(loaded.body).toMatch(/^"?DM Sans"?/);
  expect(loaded.h1).toMatch(/^"?Libre Baskerville"?/);
  expect(requested.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);
  expect(requested.filter((u) => /\.woff2?$/.test(u)).every((u) => u.startsWith('http://localhost:4173/'))).toBe(true);
});

test('US-084-AC3: the preview server applies the CSP from tauri.conf.json', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.headers()['content-security-policy']).toBe(serialized);
});

test.describe('US-084-AC3: a CSP violation is caught', () => {
  test.use({ allowCspViolations: true });

  test('US-084-AC3: an injected inline script is blocked and recorded as a violation', async ({ page, cspViolations }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
    const ran = await page.evaluate(async () => {
      (window as unknown as { __inlineRan?: boolean }).__inlineRan = false;
      const s = document.createElement('script');
      s.textContent = 'window.__inlineRan = true;';
      document.body.append(s);
      await new Promise((r) => setTimeout(r, 200));
      return (window as unknown as { __inlineRan?: boolean }).__inlineRan;
    });
    expect(ran).toBe(false);
    await expect.poll(() => page.evaluate(() => window.__cspViolations.length)).toBeGreaterThan(0);
    expect(cspViolations).toBeDefined();
  });
});
