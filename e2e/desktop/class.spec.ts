import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { mockClassFeed, openSeededClass, question, type Feed } from './class-helpers.ts';

// The class screen (B2) on the production build at the three sizes (US-032), with the real local relay for items.
test.use({ storedKey: 'K7QM4TX9WR2D8HNB' });

const SIZES = [
  { width: 1024, height: 640 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const many = (n: number) => Array.from({ length: n }, (_, i) => question(i + 1));
const feedOf = (over: Partial<Feed> = {}): Feed => ({ open: true, questions: many(30), stopReason: null, ...over });

for (const size of SIZES) {
  test(`US-032-AC1: at ${size.width}×${size.height} the back link, Start/Stop, Show QR code, Open spreadsheet and More are visible without sideways scrolling and the bubble list scrolls on its own`, async ({ page }) => {
    await page.setViewportSize(size);
    await mockClassFeed(page, feedOf({ questions: many(150) }));
    await openSeededClass(page);
    await expect(page.getByTestId('bubble').first()).toBeVisible();
    for (const [role, name] of [
      ['link', 'All classes and events'],
      ['button', 'Stop session'],
      ['button', 'Show QR code'],
      ['button', 'Open spreadsheet'],
      ['button', 'More'],
    ] as const) {
      const el = page.getByRole(role, { name });
      await expect(el, name).toBeVisible();
      const box = (await el.boundingBox())!;
      expect(box.x, `${name} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} right`).toBeLessThanOrEqual(size.width);
      expect(box.y, `${name} top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${name} bottom`).toBeLessThanOrEqual(size.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const list = page.locator('.bubble-list');
    const m = await list.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight, overflowY: getComputedStyle(el).overflowY }));
    expect(m.overflowY).toBe('auto');
    expect(m.scroll, 'the list has more bubbles than fit').toBeGreaterThan(m.client);
    await list.evaluate((el) => (el.scrollTop = 300));
    expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY), 'the page itself did not scroll').toBe(0);
  });
}

test('US-032-AC2: Tab goes back link, Start/Stop, Show QR code, Open spreadsheet, More, then the bubbles, each with a visible focus ring', async ({ page }) => {
  await mockClassFeed(page, feedOf({ questions: many(3) }));
  await openSeededClass(page);
  await expect(page.getByTestId('bubble').first()).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const cs = getComputedStyle(el);
      return { tag: el.tagName, name: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '', outline: `${cs.outlineStyle} ${cs.outlineWidth}` };
    });
  // WebKit may spend its first Tab on the document itself: start counting at the back link.
  for (let i = 0; i < 4 && (await focused()).name !== 'All classes and events'; i++) await page.keyboard.press('Tab');
  const order: string[] = [];
  for (let i = 0; i < 6; i++) {
    const f = await focused();
    order.push(f.name);
    expect(f.outline, `focus ring on ${f.name}`).toMatch(/^solid (2|3)(\.\d+)?px$/);
    if (i < 5) await page.keyboard.press('Tab');
  }
  expect(order).toEqual(['All classes and events', 'Stop session', 'Show QR code', 'Open spreadsheet', 'More', 'Hide this question']);
});

async function axeViolations(page: Page): Promise<string[]> {
  const src = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  // Evaluated through the browser protocol, which the app CSP does not govern.
  await page.evaluate(src);
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: unknown[] }> }> }> } }).axe;
    const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast', 'label', 'button-name', 'link-name', 'aria-allowed-attr', 'aria-valid-attr-value'] } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

for (const [label, feed] of [
  ['open with bubbles', feedOf({ questions: many(4) })],
  ['stopped by the host', feedOf({ open: false, questions: many(2) })],
  ['stopped automatically', feedOf({ open: false, stopReason: 'auto', questions: [] })],
] as const) {
  test(`US-032-AC3: axe finds no contrast or label violations on the class screen (${label})`, async ({ page }) => {
    // No pop-in animation: nothing to wait for before the scan (the CSS honours prefers-reduced-motion).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockClassFeed(page, feed);
    await openSeededClass(page);
    await expect(page.getByRole('button', { name: /^(Stop|Start) session$/ })).toBeVisible();
    if (feed.questions.length) {
      await expect(page.getByTestId('bubble').first()).toBeVisible();
      expect(await page.getByTestId('bubble').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    }
    expect(await axeViolations(page)).toEqual([]);
  });
}

test('US-027-AC5: a 300-character question without spaces wraps inside a bubble of at most 400 px with no sideways scroll', async ({ page }) => {
  await mockClassFeed(page, feedOf({ questions: [question(1, 'x'.repeat(300))] }));
  await openSeededClass(page);
  const bubble = page.getByTestId('bubble').first();
  await expect(bubble).toBeVisible();
  const m = await bubble.evaluate((el) => ({ w: el.getBoundingClientRect().width, scrollW: el.scrollWidth, clientW: el.clientWidth, text: el.querySelector('[data-testid="bubble-text"]')!.getBoundingClientRect().height }));
  expect(m.w).toBeLessThanOrEqual(400);
  expect(m.scrollW).toBeLessThanOrEqual(m.clientW);
  expect(m.text, 'the text wrapped onto several lines').toBeGreaterThan(60);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const list = page.locator('.bubble-list');
  expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('US-030-AC1: hovering or focusing a bubble shows its Hide button; resting it is not shown', async ({ page }) => {
  await mockClassFeed(page, feedOf({ questions: many(2) }));
  await openSeededClass(page);
  const bubble = page.getByTestId('bubble').first();
  const hide = bubble.getByRole('button', { name: 'Hide this question' });
  await expect(bubble).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(hide).toHaveCSS('opacity', '0');
  await bubble.hover();
  await expect(hide).toHaveCSS('opacity', '1');
  await page.mouse.move(0, 0);
  await expect(hide).toHaveCSS('opacity', '0');
  await hide.focus();
  await expect(hide).toHaveCSS('opacity', '1');
});

// At some widths the actions sit beside the title and More wraps alone to the left edge (owner's Test build,
// "Khuluquna"). Every width the window allows is swept, with a long and a short name.
for (const name of ['Contracts 101, Tuesday evening', 'Khuluquna']) {
  test(`US-032-AC1: with the name "${name}" the More menu opens fully inside the window at every width from 1024 to 1920`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1024, height: 800 });
    await mockClassFeed(page, feedOf());
    await page.route(/\/api\/items\/it_[A-Za-z0-9_]+$/, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const res = await route.fetch();
      const body = (await res.json()) as Record<string, unknown>;
      await route.fulfill({ response: res, json: { ...body, name, spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/e2e', spreadsheetState: 'ready' } });
    });
    await openSeededClass(page);
    await expect(page.getByRole('heading', { name })).toBeVisible();
    const more = page.getByRole('button', { name: 'More' });
    const menu = page.getByRole('menu');
    for (let width = 1024; width <= 1920; width += 8) {
      await page.setViewportSize({ width, height: 800 });
      await more.click();
      await expect(menu).toBeVisible();
      const box = (await menu.boundingBox())!;
      expect(box.x, `menu left at ${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `menu right at ${width}`).toBeLessThanOrEqual(width);
      for (const item of ['Rename', 'Archive', 'Delete']) {
        // The item is the topmost element at its own centre: nothing covers it and it is not clipped.
        const hit = await menu.getByRole('menuitem', { name: new RegExp(`^${item}`) }).evaluate((el) => {
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!top && el.contains(top);
        });
        expect(hit, `${item} reachable at ${width}`).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
    }
  });
}
