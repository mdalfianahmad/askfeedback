import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { mockClassFeed, openSeededClass, question } from './class-helpers.ts';
import { decorateItem, feedOpen, mockEventFeed } from './event-helpers.ts';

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

// S8: the class live screen (US-086-AC2/AC3 carried from S6/S7).
const classFeed = (open: boolean) => ({ open, stopReason: null, questions: Array.from({ length: 12 }, (_, i) => question(i + 1)) });

test('US-086-AC2: at 1024×640 every control on the class live screen, open and stopped, is reachable and nothing scrolls sideways', async ({ page }) => {
  await mockClassFeed(page, classFeed(true));
  await openSeededClass(page);
  await expect(page.getByTestId('bubble').first()).toBeVisible();
  await assertReachable(page, 'Class live (open)');
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('menuitem', { name: /^Rename/ })).toBeVisible();
  await assertReachable(page, 'Class live More menu');
});

test('US-086-AC2: the stopped class live screen with its banner is reachable at 1024×640', async ({ page }) => {
  await mockClassFeed(page, classFeed(false));
  await openSeededClass(page);
  await expect(page.getByText(/Session stopped\./)).toBeVisible();
  await assertReachable(page, 'Class live (stopped)');
});

test('US-086-AC3: no text starting "Preview:" on the class live screen, open or stopped', async ({ page }) => {
  const feed = classFeed(true);
  await mockClassFeed(page, feed);
  await openSeededClass(page);
  await expect(page.getByTestId('bubble').first()).toBeVisible();
  await noPreview(page, 'Class live (open)');
  feed.open = false;
  await expect(page.getByText(/Session stopped\./)).toBeVisible({ timeout: 10_000 });
  await noPreview(page, 'Class live (stopped)');
});

// S9: the event builder and the event live screen (US-086-AC2/AC3 carried from S6/S7/S8). Seeded events, read only.
async function openSeededEvent(page: Page, name: string, button: RegExp | string) {
  await page.goto('/');
  await page.getByTestId('item-card').filter({ hasText: name }).getByRole('button', { name: /^Open/ }).click();
  await expect(page.getByRole('button', { name: button })).toBeVisible();
}

test('US-086-AC2: at 1024×640 every control of the event builder, with a choice question selected, is reachable and nothing scrolls sideways', async ({ page }) => {
  await openSeededEvent(page, 'Open House 2026', 'Start collecting responses');
  await assertReachable(page, 'Event builder');
  await page.getByTestId('question-card').nth(1).getByRole('button', { name: /^2\./ }).click();
  await expect(page.getByRole('button', { name: '+ Add option' })).toBeVisible();
  await assertReachable(page, 'Event builder (choice question selected)');
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('menuitem', { name: /^Rename/ })).toBeVisible();
  await assertReachable(page, 'Event builder More menu');
});

test('US-086-AC2: at 1024×640 every control of Event live, open and stopped, is reachable and nothing scrolls sideways', async ({ page }) => {
  const feed = feedOpen();
  await mockEventFeed(page, feed);
  await decorateItem(page);
  await openSeededEvent(page, 'Annual Community Dinner', 'Stop session');
  await expect(page.getByTestId('respondent-count')).toHaveText('38');
  await assertReachable(page, 'Event live (open)');
  feed.open = false;
  await expect(page.getByText(/Session stopped\./)).toBeVisible({ timeout: 10_000 });
  await assertReachable(page, 'Event live (stopped)');
});

test('US-086-AC3: no text starting "Preview:" on the event builder or Event live, open or stopped', async ({ page }) => {
  const feed = feedOpen();
  await mockEventFeed(page, feed);
  await decorateItem(page);
  await openSeededEvent(page, 'Annual Community Dinner', 'Stop session');
  await expect(page.getByTestId('respondent-count')).toHaveText('38');
  await noPreview(page, 'Event live (open)');
  feed.open = false;
  await expect(page.getByText(/Session stopped\./)).toBeVisible({ timeout: 10_000 });
  await noPreview(page, 'Event live (stopped)');
  await page.getByRole('link', { name: 'All classes and events' }).click();
  await openSeededEvent(page, 'Open House 2026', 'Start collecting responses');
  await noPreview(page, 'Event builder');
});
