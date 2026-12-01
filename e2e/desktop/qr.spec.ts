import jsQR from 'jsqr';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const LABEL = 'qr-it_aaaaaaaaaaaaaaaaaaa1';
const CLASS_URL = 'https://ask.example.org/c/MN4K7Q';
const EVENT_URL = 'https://ask.example.org/f/RT8W3H';
const route = (kind: string, name: string, url: string) =>
  `/qr?${new URLSearchParams({ kind, name, url }).toString()}`;

/** Runs this page as QR window `LABEL` with qr_fullscreen and qr_exit_fullscreen mocked. */
async function asQrWindow(page: Page) {
  await page.addInitScript((label) => {
    const internals = (window as unknown as { __TAURI_INTERNALS__: Record<string, any> }).__TAURI_INTERNALS__;
    internals.metadata.currentWindow.label = label;
    internals.metadata.currentWebview = { windowLabel: label, label };
    const original = internals.invoke;
    internals.invoke = async (cmd: string, args: unknown) => {
      if (cmd === 'plugin:event|listen') return 1;
      if (cmd === 'plugin:event|unlisten') return null;
      if (cmd === 'qr_fullscreen') {
        window.__ipcCalls.push({ cmd, args });
        return { ok: true, monitorName: 'Projector', strategy: 'a', tried: ['a'] };
      }
      if (cmd === 'qr_exit_fullscreen') {
        window.__ipcCalls.push({ cmd, args });
        return null;
      }
      return original(cmd, args);
    };
  }, LABEL);
}

/**
 * Decodes the QR the page rendered: its SVG markup is rasterised by the browser in a blank page
 * (an element screenshot would inject a stylesheet the app's CSP blocks in WebKit), then jsQR reads it.
 */
async function decodeRendered(page: Page): Promise<string | null> {
  const svg = await page.locator('.qr-tile svg').evaluate((el) => {
    const copy = el.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', '400');
    copy.setAttribute('height', '400');
    return copy.outerHTML;
  });
  const blank = await page.context().newPage();
  const { w, h, px } = await blank.evaluate(async (markup) => {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 400;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0, 400, 400);
    return { w: c.width, h: c.height, px: Array.from(ctx.getImageData(0, 0, c.width, c.height).data) };
  }, svg);
  await blank.close();
  return jsQR(Uint8ClampedArray.from(px), w, h)?.data ?? null;
}

test.describe('QR window and fullscreen (production build, mocked IPC)', () => {
  test.beforeEach(async ({ page }) => {
    await asQrWindow(page);
  });

  test('US-033-AC3: the class QR window copies B3 at 560x800', async ({ page }) => {
    await page.setViewportSize({ width: 560, height: 800 });
    await page.goto(route('class', 'Contracts 101, Tuesday evening', CLASS_URL));
    await expect(page.getByRole('heading', { level: 1, name: 'Scan to ask your questions' })).toBeVisible();
    await expect(page.getByText('Contracts 101, Tuesday evening')).toBeVisible();
    await expect(page.getByText('ask.example.org/c/MN4K7Q', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeVisible();
    await expect(page.getByText('Shows on your extended display. If none is found, it fills this screen.')).toBeVisible();
    const bg = await page.locator('.qr-win').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toBe('rgb(0, 0, 0)');
    const tile = await page.locator('.qr-tile').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(tile).toBe('rgb(255, 255, 255)');
    // headline above the tile, button below it, all inside the window
    const h = await page.getByRole('heading', { level: 1 }).boundingBox();
    const t = await page.locator('.qr-tile').boundingBox();
    const b = await page.getByRole('button', { name: 'Fullscreen' }).boundingBox();
    expect(h && t && b && h.y + h.height <= t.y && t.y + t.height <= b.y && b.y + b.height <= 800).toBe(true);
  });

  test('US-033-AC3: the event QR window copies B7, and fits at the 400x560 minimum', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 560 });
    await page.goto(route('event', 'Annual Community Dinner', EVENT_URL));
    await expect(page.getByRole('heading', { level: 1, name: 'Scan to share your feedback' })).toBeVisible();
    await expect(page.getByText('ask.example.org/f/RT8W3H', { exact: true })).toBeVisible();
    const b = await page.getByRole('button', { name: 'Fullscreen' }).boundingBox();
    expect(b && b.x >= 0 && b.x + b.width <= 400).toBe(true);
  });

  test('US-034-AC1: the rendered QR decodes to exactly the class and event URLs', async ({ page }) => {
    await page.setViewportSize({ width: 560, height: 800 });
    await page.goto(route('class', 'Contracts 101, Tuesday evening', CLASS_URL));
    expect(await decodeRendered(page)).toBe(CLASS_URL);
    await page.goto(route('event', 'Annual Community Dinner', EVENT_URL));
    expect(await decodeRendered(page)).toBe(EVENT_URL);
  });

  for (const [w, h] of [
    [1920, 1080],
    [1280, 800],
    [1024, 1000],
    [1366, 768],
  ] as const) {
    test(`US-035-AC4: fullscreen at ${w}x${h}: black, white tile, QR side min(60% h, 45% w), headline >= 5% h`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(route('class', 'Contracts 101, Tuesday evening', CLASS_URL));
      await page.getByRole('button', { name: 'Fullscreen' }).click();
      await expect(page.getByRole('button', { name: 'Exit fullscreen (Esc)' })).toBeVisible();
      const box = await page.locator('.qr-fs .qr-tile svg').boundingBox();
      const side = Math.min(0.6 * h, 0.45 * w);
      expect(Math.abs((box?.width ?? 0) - side)).toBeLessThanOrEqual(1);
      expect(Math.abs((box?.height ?? 0) - side)).toBeLessThanOrEqual(1);
      const fs = await page.locator('.qr-fs').evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fs).toBe('rgb(0, 0, 0)');
      const tile = await page.locator('.qr-fs .qr-tile').evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(tile).toBe('rgb(255, 255, 255)');
      const size = await page.getByRole('heading', { level: 1 }).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeGreaterThanOrEqual(0.05 * h);
      // nothing pushed off-screen
      for (const sel of ['.qr-fs .qr-tile', '.qr-fs-exit', '.qr-fs-headline']) {
        const r = await page.locator(sel).boundingBox();
        expect(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= w + 0.5 && r.y + r.height <= h + 0.5, sel).toBe(true);
      }
      await expect(page.getByText('Class Q&A')).toBeVisible();
      await expect(page.getByText('Point your phone camera at the code.')).toBeVisible();
      expect(await decodeRendered(page)).toBe(CLASS_URL);
    });
  }

  test('US-035-AC4: the event fullscreen view copies B8', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(route('event', 'Annual Community Dinner', EVENT_URL));
    await page.getByRole('button', { name: 'Fullscreen' }).click();
    await expect(page.getByText('Event feedback')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Scan to share your feedback' })).toBeVisible();
    await expect(page.getByText('Annual Community Dinner')).toBeVisible();
  });

  test('US-037-AC1: Esc exits fullscreen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(route('class', 'Contracts 101, Tuesday evening', CLASS_URL));
    await page.getByRole('button', { name: 'Fullscreen' }).click();
    await expect(page.getByRole('button', { name: 'Exit fullscreen (Esc)' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeVisible();
    const calls = await page.evaluate(() => window.__ipcCalls.filter((c) => c.cmd.startsWith('qr_')));
    expect(calls).toEqual([
      { cmd: 'qr_fullscreen', args: { label: LABEL } },
      { cmd: 'qr_exit_fullscreen', args: { label: LABEL } },
    ]);
  });

  test('US-037-AC2: the "Exit fullscreen (Esc)" button exits', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(route('event', 'Annual Community Dinner', EVENT_URL));
    await page.getByRole('button', { name: 'Fullscreen' }).click();
    await page.getByRole('button', { name: 'Exit fullscreen (Esc)' }).click();
    await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeVisible();
    const cmds = await page.evaluate(() => window.__ipcCalls.map((c) => c.cmd).filter((c) => c.startsWith('qr_')));
    expect(cmds).toEqual(['qr_fullscreen', 'qr_exit_fullscreen']);
  });
});
