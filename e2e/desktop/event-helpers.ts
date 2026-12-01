// Shared by the event e2e specs. Events are created on the real local relay by the test itself (unique names, so
// parallel specs and both browsers never touch each other's data); the live feed is answered by the test when a
// fixed count or time is needed.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { APIRequestContext, Page } from '@playwright/test';
import { KEY_DISPLAY } from '../../fixtures/index.ts';

export const RELAY = 'http://localhost:8787';
const auth = { Authorization: `Bearer ${KEY_DISPLAY}` };

export interface QSpec {
  text: string;
  type?: 'short' | 'paragraph' | 'multiple_choice' | 'checkboxes';
  required?: boolean;
  options?: string[];
}
export interface CreatedEvent {
  id: string;
  code: string;
  name: string;
}

const uniq = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** POST /api/items (a new event) then PUT its form, both on the real local relay. */
export async function createEvent(request: APIRequestContext, label: string, questions: QSpec[] = []): Promise<CreatedEvent> {
  const name = `${label} ${uniq()}`;
  const res = await request.post(`${RELAY}/api/items`, { headers: auth, data: { kind: 'event', name } });
  if (res.status() !== 201) throw new Error(`create event: ${res.status()} ${await res.text()}`);
  const item = (await res.json()) as { id: string; code: string };
  if (questions.length) {
    const got = (await (await request.get(`${RELAY}/api/items/${item.id}`, { headers: auth })).json()) as { form: { title: string; version: number } };
    const put = await request.put(`${RELAY}/api/items/${item.id}/form`, {
      headers: auth,
      data: {
        title: got.form.title,
        description: '',
        version: got.form.version,
        questions: questions.map((q) => ({ text: q.text, type: q.type ?? 'short', required: q.required ?? false, options: q.options ?? [] })),
      },
    });
    if (put.status() !== 200) throw new Error(`put form: ${put.status()} ${await put.text()}`);
  }
  return { id: item.id, code: item.code, name };
}

/** POST start on the real relay: the item list then reports the event as open, so Home opens Event live. */
export async function startEvent(request: APIRequestContext, e: CreatedEvent): Promise<void> {
  const res = await request.post(`${RELAY}/api/items/${e.id}/session/start`, { headers: auth });
  if (res.status() !== 200) throw new Error(`start: ${res.status()} ${await res.text()}`);
}

export async function deleteEvent(request: APIRequestContext, e: CreatedEvent): Promise<void> {
  await request.post(`${RELAY}/api/items/${e.id}/session/stop`, { headers: auth }).catch(() => {});
  await request.delete(`${RELAY}/api/items/${e.id}`, { headers: auth }).catch(() => {});
}

/** One response from a phone: the public routes, no key. */
export async function submitResponse(request: APIRequestContext, e: CreatedEvent, text: string): Promise<void> {
  const pub = (await (await request.get(`${RELAY}/api/public/items/${e.code}`)).json()) as {
    sittingId: string;
    form: { questions: Array<{ id: string; type: string; options: string[] }> };
  };
  const submissionId = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const answerFor = (q: { type: string; options: string[] }) => (q.type === 'multiple_choice' ? q.options[0]! : q.type === 'checkboxes' ? [q.options[0]!] : text);
  const answers = Object.fromEntries(pub.form.questions.map((q) => [q.id, answerFor(q)]));
  const res = await request.post(`${RELAY}/api/public/items/${e.code}/submissions`, { data: { submissionId, sittingId: pub.sittingId, answers } });
  if (res.status() !== 201) throw new Error(`submit: ${res.status()} ${await res.text()}`);
}

/** Home → the event's card → its screen (the builder when not open, Event live when open). */
export async function openEvent(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByTestId('item-card').filter({ hasText: name }).getByRole('button', { name: /^Open/ }).click();
}

const T0 = Date.parse('2026-12-01T11:30:00Z');
export interface EventFeed {
  open: boolean;
  count: number;
  lastAt: number | null;
  stopReason: 'host' | 'auto' | null;
}
export const feedOpen = (over: Partial<EventFeed> = {}): EventFeed => ({ open: true, count: 38, lastAt: T0 + 18 * 60_000, stopReason: null, ...over });

const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-headers': 'Authorization, Content-Type',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
});

/** Answers GET /live for any item from `feed` (mutable: change it while the page polls). */
export async function mockEventFeed(page: Page, feed: EventFeed): Promise<void> {
  await page.route('**/api/items/*/live*', async (route) => {
    const origin = new URL(page.url()).origin;
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    await route.fulfill({
      status: 200,
      headers: cors(origin),
      json: {
        open: feed.open,
        sitting: { id: 'st_e2e', startedAt: T0, stoppedAt: feed.open ? null : T0 + 3_600_000, stopReason: feed.open ? null : feed.stopReason, tabTitle: '1 Dec 2026' },
        count: feed.count,
        lastAt: feed.lastAt,
        questions: [],
        hiddenIds: [],
        cursor: 0,
        pendingWrites: 0,
        google: { state: 'ok', lastError: null, lastSuccessAt: null },
      },
    });
  });
}

/** The seeded and new events have no spreadsheet link yet on the fake driver: give GET item one, as the class specs do. */
export async function decorateItem(page: Page): Promise<void> {
  await page.route(/\/api\/items\/it_[A-Za-z0-9_]+$/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    try {
      const res = await route.fetch();
      const body = (await res.json()) as Record<string, unknown>;
      await route.fulfill({ response: res, json: { ...body, spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/e2e', spreadsheetState: 'ready' } });
    } catch {
      // A poll still on its way when the page navigates away has nobody left to answer.
      await route.abort().catch(() => {});
    }
  });
}

export async function axeViolations(page: Page): Promise<string[]> {
  const src = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  await page.evaluate(src);
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: unknown[] }> }> }> } }).axe;
    const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast', 'label', 'button-name', 'link-name', 'aria-allowed-attr', 'aria-valid-attr-value'] } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

/** Every control inside the window (no sideways scroll); the page may scroll down, the controls are reachable. */
export async function expectNoSidewaysScroll(page: Page, width: number, label: string): Promise<void> {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  if (!fits) throw new Error(`${label}: horizontal scroll`);
  const boxes = await page.locator('button:visible, input:visible, textarea:visible, a[href]:visible').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { name: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30), left: r.left, right: r.right };
    }),
  );
  for (const b of boxes) {
    if (b.left < 0 || b.right > width) throw new Error(`${label}: control "${b.name}" is outside the window (${b.left}..${b.right} of ${width})`);
  }
}
