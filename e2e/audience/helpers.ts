// Shared helpers for the phone suite. Fixtures come from /fixtures (TESTING.md section 4).
import { expect, type APIRequestContext, type Page, type Route } from '@playwright/test';
import { CLASS_CODE, EVENT_CODE, KEY_DISPLAY } from '../../fixtures/index.ts';

export const CLASS_ID = 'it_aaaaaaaaaaaaaaaaaaa1';
export const EVENT_ID = 'it_aaaaaaaaaaaaaaaaaaa4';
export const CLASS_NAME = 'Contracts 101, Tuesday evening';
export const EVENT_NAME = 'Annual Community Dinner';
export { CLASS_CODE, EVENT_CODE };

export const SIZES = [
  { name: '320x568', width: 320, height: 568 },
  { name: '390x844', width: 390, height: 844 },
  { name: '430x932', width: 430, height: 932 },
  { name: '844x390', width: 844, height: 390 },
] as const;

export const SITTING = 'st_test00000000000000001';
const API = '**/api/public/items/';

/** The five form questions of fixture event RT8W3H, as the relay returns them. */
export const FORM_QUESTIONS = [
  { id: 'fq_aaaaaaaaaaaaaaaaaaa1', text: 'What did you enjoy most about the evening?', type: 'paragraph', required: false, options: [] },
  { id: 'fq_aaaaaaaaaaaaaaaaaaa2', text: 'How did you hear about this event?', type: 'multiple_choice', required: true, options: ['Friend or family', 'Social media', 'Poster or flyer', 'Other'] },
  { id: 'fq_aaaaaaaaaaaaaaaaaaa3', text: 'Which parts did you attend?', type: 'checkboxes', required: false, options: ['Dinner', 'Performance', 'Silent auction'] },
  { id: 'fq_aaaaaaaaaaaaaaaaaaa4', text: 'Anything we should change next time?', type: 'paragraph', required: false, options: [] },
  { id: 'fq_aaaaaaaaaaaaaaaaaaa5', text: 'Your name (optional)', type: 'short', required: false, options: [] },
] as const;

export const classBody = (open = true) => ({ kind: 'class', name: CLASS_NAME, open, sittingId: open ? SITTING : null });
export const eventBody = (open = true, questions: readonly object[] = FORM_QUESTIONS) => ({
  kind: 'event',
  name: EVENT_NAME,
  open,
  sittingId: open ? SITTING : null,
  form: { title: EVENT_NAME, description: 'Thank you for joining us. Your answers help us plan the next one.', questions },
});

const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
export const errorBody = (code: string, message: string, detail?: unknown) => ({ error: { code, message, ...(detail === undefined ? {} : { detail }) } });

/** Answer GET /api/public/items/:code with a canned body (public route, so no Authorization header is ever involved). */
export async function mockItem(page: Page, code: string, status: number, body: unknown, calls?: { n: number }): Promise<void> {
  await page.route(`${API}${code}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    if (calls) calls.n += 1;
    return route.fulfill(json(status, body));
  });
}

/** Answer POST …/submissions with a canned body and record every request body. */
export async function mockSubmit(page: Page, code: string, status: number, body: unknown, bodies?: unknown[]): Promise<void> {
  await page.route(`${API}${code}/submissions`, async (route) => {
    bodies?.push(route.request().postDataJSON());
    return route.fulfill(json(status, body));
  });
}

export interface Seen {
  body: Record<string, unknown>;
  deviceId: string | undefined;
  authorization: string | undefined;
}

/** Record every submission request the page makes; the handler decides what to do with each. */
export async function onSubmit(page: Page, code: string, handler: (route: Route, n: number) => Promise<void>): Promise<Seen[]> {
  const seen: Seen[] = [];
  await page.route(`${API}${code}/submissions`, async (route) => {
    const r = route.request();
    seen.push({ body: r.postDataJSON() as Record<string, unknown>, deviceId: r.headers()['x-device-id'], authorization: r.headers()['authorization'] });
    await handler(route, seen.length);
  });
  return seen;
}

export const created = (route: Route) => route.fulfill(json(201, { status: 'received' }));

/** Install a paused fake clock so timers (10 s timeout, 300 ms draft save) move only when the test says. */
export async function pauseClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

/** The host's live count for an item, read with the host key (verification only; the phone never has it). */
export async function liveCount(request: APIRequestContext, itemId: string): Promise<{ count: number; texts: string[] }> {
  const res = await request.get(`/api/items/${itemId}/live`, { headers: { Authorization: `Bearer ${KEY_DISPLAY}` } });
  expect(res.status()).toBe(200);
  const live = (await res.json()) as { count: number; questions: Array<{ text: string }> };
  return { count: live.count, texts: live.questions.map((q) => q.text) };
}

export const stored = (page: Page, area: 'sessionStorage' | 'localStorage') =>
  page.evaluate((a) => Object.fromEntries(Object.entries(window[a as 'sessionStorage'])), area);

export const bar = (page: Page, text: string) => expect(page.locator('.bar')).toHaveText(text);

/** The draft the page keeps in sessionStorage for a code, parsed (null when none). */
export const draftOf = (page: Page, code: string) =>
  page.evaluate((c) => {
    const raw = window.sessionStorage.getItem(`af.draft.${c}`);
    return raw === null ? null : (JSON.parse(raw) as { submissionId: string; text: string; answers: Record<string, unknown>; types: Record<string, string> });
  }, code);

/** Set a field's value the way a keyboard or IME does: through the native setter, so React sees the change. */
export async function setValue(page: Page, selector: string, value: string, events: Array<'compositionstart' | 'input' | 'compositionend'>): Promise<void> {
  await page.locator(selector).evaluate(
    (el, args) => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      for (const name of args.events) {
        if (name === 'input') {
          Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, args.value);
          el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', isComposing: true }));
        } else {
          el.dispatchEvent(new CompositionEvent(name, { bubbles: true, data: args.value }));
        }
      }
    },
    { value, events },
  );
}

export const rgb = (page: Page, selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).color);
export const BRICK = 'rgb(121, 38, 25)';
export const MUTED = 'rgb(100, 92, 83)';
