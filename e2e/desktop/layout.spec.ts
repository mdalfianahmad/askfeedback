import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

// US-086-AC2 at the minimum window size. Builder and live screens arrive in S8/S9 and add themselves here.
test.use({ viewport: { width: 1024, height: 640 }, storedKey: 'K7QM4TX9WR2D8HNB' });

async function assertReachable(page: Page, screen: string) {
  const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(noHScroll, `${screen}: horizontal scroll`).toBe(true);
  const controls = page.locator('button, input, [role="tab"], a[href]');
  const n = await controls.count();
  expect(n, `${screen}: controls`).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const c = controls.nth(i);
    await c.scrollIntoViewIfNeeded();
    const box = await c.boundingBox();
    expect(box, `${screen}: control ${i} has a box`).not.toBeNull();
    expect(box!.x, `${screen}: control ${i} left`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `${screen}: control ${i} right`).toBeLessThanOrEqual(1024);
    expect(box!.y, `${screen}: control ${i} top`).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height, `${screen}: control ${i} bottom`).toBeLessThanOrEqual(640);
  }
  const scrollX = await page.evaluate(() => window.scrollX);
  expect(scrollX, `${screen}: scrolled sideways`).toBe(0);
}

async function noPreview(page: Page, screen: string) {
  const text = await page.evaluate(() => document.body.innerText);
  expect(text, screen).not.toMatch(/Preview:/);
}

test('US-086-AC2: at 1024×640 every control on Home and Settings is reachable by vertical scrolling, no horizontal scroll', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
  await assertReachable(page, 'Home');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rotate key' })).toBeEnabled();
  await assertReachable(page, 'Settings');
  await page.getByRole('button', { name: 'Rotate key' }).click();
  await assertReachable(page, 'Settings rotate dialog');
});

test('US-086-AC2: at 1024×640 the Create dialog and an item screen with its More menu are reachable without sideways scroll', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('item-card').first()).toBeVisible();
  await page.getByRole('button', { name: 'New' }).click();
  await assertReachable(page, 'Create dialog');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByTestId('item-card').filter({ hasText: 'Business Law, Thursday' }).getByRole('button', { name: /^Open/ }).click();
  await expect(page.getByRole('heading', { name: 'Business Law, Thursday' })).toBeVisible();
  await assertReachable(page, 'Item screen');
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('menuitem', { name: /^Rename/ })).toBeVisible();
  await assertReachable(page, 'Item screen More menu');
});

test('US-086-AC3: no text starting "Preview:" on Home or Settings', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
  await noPreview(page, 'Home');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await noPreview(page, 'Settings');
  await page.getByRole('button', { name: 'Back to home' }).click();
  await page.getByTestId('item-card').first().getByRole('button', { name: /^Open/ }).click();
  await expect(page.getByRole('link', { name: 'All classes and events' })).toBeVisible();
  await noPreview(page, 'Item screen');
});

test.describe('Connect', () => {
  test.use({ storedKey: null });

  test('US-086-AC2: at 1024×640 every control on Connect (both tabs) is reachable by vertical scrolling', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Connect this computer' })).toBeVisible();
    await assertReachable(page, 'Connect join');
    await page.getByRole('tab', { name: 'Start a new workspace' }).click();
    await assertReachable(page, 'Connect new');
  });

  test('US-086-AC3: no text starting "Preview:" on Connect, either tab', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Connect this computer' })).toBeVisible();
    await noPreview(page, 'Connect join');
    await page.getByRole('tab', { name: 'Start a new workspace' }).click();
    await noPreview(page, 'Connect new');
  });
});
