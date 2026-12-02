// Shared by the class-screen e2e specs: the class screen on the real local relay, with the live feed and the
// spreadsheet link answered by the test (the seeded sittings are older than 12 h and have no sheet).
import { expect, type Page } from '@playwright/test';

export interface FeedQuestion {
  id: string;
  seq: number;
  text: string;
  receivedAt: number;
}

export interface Feed {
  open: boolean;
  questions: FeedQuestion[];
  stopReason: 'host' | 'auto' | null;
}

const T0 = Date.parse('2026-12-01T11:30:00Z');
export const question = (seq: number, text = `Question number ${seq}`): FeedQuestion => ({ id: `qq_${seq}`, seq, text, receivedAt: T0 + seq * 60_000 });

const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-headers': 'Authorization, Content-Type',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
});

/** Routes GET /live (from `feed`) and decorates GET /api/items/:id with a spreadsheet link. */
export async function mockClassFeed(page: Page, feed: Feed): Promise<void> {
  await page.route('**/api/items/*/live*', async (route) => {
    const origin = new URL(page.url()).origin;
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    const after = Number(new URL(route.request().url()).searchParams.get('after') ?? '0');
    const fresh = feed.questions.filter((q) => q.seq > after);
    await route.fulfill({
      status: 200,
      headers: cors(origin),
      json: {
        open: feed.open,
        sitting: { id: 'st_e2e', startedAt: T0, stoppedAt: feed.open ? null : T0 + 3_600_000, stopReason: feed.open ? null : feed.stopReason, tabTitle: '1 Dec 2026' },
        count: feed.questions.length,
        lastAt: null,
        questions: fresh,
        hiddenIds: [],
        cursor: fresh.length ? fresh[fresh.length - 1]!.seq : after,
        pendingWrites: 0,
        google: { state: 'ok', lastError: null, lastSuccessAt: null },
      },
    });
  });
  await page.route(/\/api\/items\/it_[A-Za-z0-9_]+$/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ response: res, json: { ...body, spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/e2e', spreadsheetState: 'ready' } });
  });
}

/** Home → the seeded class card → its screen. */
export async function openSeededClass(page: Page): Promise<void> {
  await page.goto('/');
  const card = page.getByTestId('item-card').filter({ hasText: 'Contracts 101, Tuesday evening' });
  await card.getByRole('button', { name: /^Open/ }).click();
  await page.getByRole('button', { name: /Show QR code/ }).waitFor();
  // More stays disabled until the item itself has loaded, which can land after the feed. Until then Tab skips
  // the disabled buttons (US-032-AC2 failed about 1 run in 6 on that race).
  await expect(page.getByRole('button', { name: 'More' })).toBeEnabled();
}
