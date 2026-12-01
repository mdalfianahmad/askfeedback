import { expect, test } from './fixtures.ts';

// The desktop e2e suite runs against the release configuration (`npm run build`, no VITE_DIAGNOSTICS).
test('US-093-AC6: in a release build /dev/display has no diagnostics screen', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', async (r) => {
    if (r.url().endsWith('.js')) scripts.push(await r.text());
  });
  await page.goto('/dev/display');
  // The normal app renders instead (Connect, since no key is stored).
  await expect(page.getByRole('heading', { name: 'Connect this computer' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Display diagnostics' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Display diagnostics' })).toHaveCount(0);
  const calls = await page.evaluate(() => window.__ipcCalls.map((c) => c.cmd));
  expect(calls).not.toContain('display_monitors');
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.some((s) => s.includes('Display diagnostics'))).toBe(false);
});
