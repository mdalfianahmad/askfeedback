import { expect, test } from '@playwright/test';
import { CLASS_CODE, EVENT_CODE } from '../../fixtures/index.ts';

test('US-085-AC3: /c/MN4K7Q and /f/RT8W3H load the production audience build from wrangler dev', async ({ page, request }) => {
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));

  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);

  await page.goto(`/c/${CLASS_CODE}`);
  await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-kind', 'class');
  await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-code', CLASS_CODE);

  await page.goto(`/f/${EVENT_CODE.toLowerCase()}`);
  await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-kind', 'event');
  await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-code', EVENT_CODE);

  // Production build, not a dev server: hashed bundles, no Vite client, no font CDN.
  expect(requested.some((u) => /\/assets\/index-[\w-]+\.js$/.test(u))).toBe(true);
  expect(requested.filter((u) => u.includes('/@vite/') || u.includes('/src/'))).toEqual([]);
  expect(requested.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);
});
