import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { CLASS_CODE, CLASS_NAME, EVENT_CODE, EVENT_NAME, SIZES, classBody, created, errorBody, eventBody, mockItem, onSubmit } from './helpers.ts';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

interface State {
  name: string;
  title: string;
  open: (page: Page) => Promise<void>;
}

const classTitle = `Class Q&A, ${CLASS_NAME}`;
const eventTitle = `Event feedback, ${EVENT_NAME}`;

async function classCompose(page: Page, open = true) {
  await mockItem(page, CLASS_CODE, 200, classBody(open));
  await page.goto(`/c/${CLASS_CODE}`);
}
async function classSend(page: Page, handler: Parameters<typeof onSubmit>[2]) {
  await classCompose(page);
  await onSubmit(page, CLASS_CODE, handler);
  await page.getByLabel('Your question').fill('Does the same rule apply to online contracts?');
  await page.getByRole('button', { name: 'Send question' }).click();
}
async function eventForm(page: Page, open = true) {
  await mockItem(page, EVENT_CODE, 200, eventBody(open));
  await page.goto(`/f/${EVENT_CODE}`);
}
async function eventSubmit(page: Page, handler: Parameters<typeof onSubmit>[2]) {
  await eventForm(page);
  await onSubmit(page, EVENT_CODE, handler);
  await page.getByRole('radio', { name: 'Social media' }).check();
  await page.getByRole('checkbox', { name: 'Dinner' }).check();
  await page.getByRole('button', { name: 'Submit' }).click();
}

export const STATES: State[] = [
  { name: 'B9 class ask', title: classTitle, open: (p) => classCompose(p) },
  { name: 'B9 class ask at the limit', title: classTitle, open: async (p) => { await classCompose(p); await p.getByLabel('Your question').fill('a'.repeat(300)); } },
  { name: 'B10 question sent', title: classTitle, open: async (p) => { await classSend(p, created); await p.getByRole('heading', { name: 'Question sent' }).waitFor(); } },
  { name: 'B13 class not open', title: classTitle, open: (p) => classCompose(p, false) },
  { name: 'B16 send failed', title: classTitle, open: async (p) => { await classSend(p, (r) => r.abort('failed')); await p.getByText('Not sent.').waitFor(); } },
  { name: 'B16 rate limited', title: classTitle, open: async (p) => { await classSend(p, (r) => r.fulfill(json(429, errorBody('RATE_LIMITED', 'x')))); await p.getByText('Not sent.').waitFor(); } },
  { name: 'B11 event form', title: eventTitle, open: (p) => eventForm(p) },
  { name: 'B11 required errors', title: eventTitle, open: async (p) => { await eventForm(p); await p.getByRole('button', { name: 'Submit' }).click(); await p.getByText('This question is required.').waitFor(); } },
  { name: 'B12 thank you', title: eventTitle, open: async (p) => { await eventSubmit(p, created); await p.getByRole('heading', { name: 'Thank you' }).waitFor(); } },
  { name: 'B12 already shared', title: eventTitle, open: async (p) => { await eventSubmit(p, created); await p.getByRole('heading', { name: 'Thank you' }).waitFor(); await p.reload(); await p.getByText('You already shared feedback for this session.').waitFor(); } },
  { name: 'B14 event not open', title: eventTitle, open: (p) => eventForm(p, false) },
  { name: 'B18 submit failed', title: eventTitle, open: async (p) => { await eventSubmit(p, (r) => r.abort('failed')); await p.getByText('Not submitted.').waitFor(); } },
  { name: 'form changed', title: eventTitle, open: async (p) => { await eventSubmit(p, (r) => r.fulfill(json(409, errorBody('FORM_CHANGED', 'x')))); await p.getByRole('button', { name: 'Load new version' }).waitFor(); } },
  {
    name: 'B15 cannot reach the server',
    title: 'Ask & Feedback',
    open: async (p) => {
      await p.route(`**/api/public/items/${CLASS_CODE}`, (r) => r.abort('failed'));
      await p.goto(`/c/${CLASS_CODE}`);
      await p.getByRole('heading', { name: "Can't reach the server" }).waitFor();
    },
  },
  {
    name: 'B17 code does not work',
    title: 'Ask & Feedback',
    open: async (p) => {
      await p.goto('/c/abc');
      await p.getByRole('heading', { name: "This code doesn't work" }).waitFor();
    },
  },
];

/** A clean slate between states in one test: no leftover routes, drafts or thank-you memory. */
async function reset(page: Page): Promise<Page> {
  const fresh = await page.context().newPage();
  await page.close();
  await fresh.goto('/x/reset');
  await fresh.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  return fresh;
}

declare global {
  interface Window {
    axe: { run: (ctx?: unknown, opts?: unknown) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: unknown[]; html: string }> }> }> };
  }
}

test.describe('US-064 phone pages on real phones and sizes', () => {
  for (const size of SIZES) {
    for (const state of STATES) {
      test(`US-064-AC1 US-064-AC2 US-064-AC4 US-064-AC6: ${state.name} at ${size.name}: no sideways scroll, 44 px targets, no "Preview:", axe clean`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await state.open(page);
        // AC1: nothing wider than the screen
        // (compared with the size under test, not window.innerWidth: a mobile browser widens its layout viewport to fit overflow)
        const widths = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
        expect(widths.doc, 'document wider than the screen').toBeLessThanOrEqual(size.width);
        expect(widths.body, 'body wider than the screen').toBeLessThanOrEqual(size.width);
        // AC2: every button, link-button and choice is at least 44 px tall
        const small = await page.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLElement>("button, a[href], label.choice"))
            .map((el) => ({ tag: el.tagName, text: (el.textContent ?? '').trim().slice(0, 30), h: el.getBoundingClientRect().height }))
            .filter((t) => t.h < 44),
        );
        expect(small, 'targets under 44 px').toEqual([]);
        // AC4: no "Preview:" anywhere
        expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/Preview:/);
        // AC6: axe finds no violations (contrast and labels included)
        await page.addScriptTag({ path: AXE });
        const result = await page.evaluate(() => window.axe.run(document));
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 80)).join(' | ')}`)).toEqual([]);
      });
    }
  }

  test('US-064-AC3: every request on every state goes to the relay host, and the fonts are self-hosted files', async ({ page }) => {
    test.setTimeout(120_000); // loads all 15 states in one test
    const hosts = new Set<string>();
    const urls: string[] = [];
    page.context().on('request', (r) => {
      if (r.url().startsWith('data:') || r.url().startsWith('blob:')) return;
      hosts.add(new URL(r.url()).host);
      urls.push(r.url());
    });
    let current = page;
    for (const state of STATES) {
      current = await reset(current);
      await state.open(current);
    }
    current = await reset(current);
    await current.goto(`/c/${CLASS_CODE}`);
    await current.getByRole('heading', { name: CLASS_NAME }).waitFor();
    await current.evaluate(() => document.fonts.ready);
    expect([...hosts]).toEqual(['localhost:8787']);
    expect(urls.some((u) => u.endsWith('.woff2'))).toBe(true);
    expect(urls.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);
  });

  test('US-064-AC7: <html lang="en"> and the title names the class or the event', async ({ page }) => {
    test.setTimeout(120_000); // loads all 15 states in one test
    let current = page;
    for (const state of STATES) {
      current = await reset(current);
      await state.open(current);
      await expect(current.locator('html')).toHaveAttribute('lang', 'en');
      await expect(current, state.name).toHaveTitle(state.title);
    }
  });

  test('US-064-AC7: a lowercase event code gives "Event feedback, <title>" from the real relay', async ({ page }) => {
    await page.goto(`/f/${EVENT_CODE.toLowerCase()}`);
    await page.getByRole('heading', { name: EVENT_NAME }).waitFor();
    await expect(page).toHaveTitle(`Event feedback, ${EVENT_NAME}`);
  });
});

test.describe('US-064-AC5 JavaScript off', () => {
  test.use({ javaScriptEnabled: false });
  for (const path of ['/', `/c/${CLASS_CODE}`, `/f/${EVENT_CODE}`]) {
    test(`US-064-AC5: ${path} shows "This page needs JavaScript turned on."`, async ({ page }) => {
      // Playwright cannot query the DOM with scripting off, so the page is observed two ways:
      // the parsed document holds the message in the body, and the screen differs from the same page without it.
      await page.goto(path);
      const html = await page.content();
      expect(html).toMatch(/<body[^>]*>[\s\S]*<noscript>[\s\S]*This page needs JavaScript turned on\.[\s\S]*<\/noscript>/);
      const withMessage = await page.screenshot();
      expect((await page.screenshot()).equals(withMessage), 'screenshot is stable').toBe(true);
      await page.route('**/*', async (route) => {
        const res = await route.fetch();
        if (!(res.headers()['content-type'] ?? '').includes('text/html')) return route.fulfill({ response: res });
        const body = (await res.text()).replace(/<noscript>[\s\S]*?<\/noscript>/, '');
        return route.fulfill({ response: res, body });
      });
      await page.goto(path);
      const without = await page.screenshot();
      expect(without.equals(withMessage), 'the message is drawn on screen').toBe(false);
    });
  }
});
