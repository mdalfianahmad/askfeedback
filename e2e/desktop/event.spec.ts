import { expect, test } from './fixtures.ts';
import {
  axeViolations,
  createEvent,
  decorateItem,
  deleteEvent,
  expectNoSidewaysScroll,
  feedOpen,
  mockEventFeed,
  openEvent,
  startEvent,
  submitResponse,
  type CreatedEvent,
} from './event-helpers.ts';

// The event builder (B5) and event live (B6) on the production build, at the three sizes, with the real local relay.
test.use({ storedKey: 'K7QM4TX9WR2D8HNB' });

const SIZES = [
  { width: 1024, height: 640 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const FORM = [
  { text: 'What did you enjoy most about the evening?', type: 'paragraph' as const },
  { text: 'How did you hear about this event?', type: 'multiple_choice' as const, required: true, options: ['Friend or family', 'Social media', 'Poster or flyer', 'Other'] },
  { text: 'Which parts did you attend?', type: 'checkboxes' as const, options: ['Dinner', 'Performance', 'Silent auction'] },
];

test.describe('with an event of its own', () => {
  let ev: CreatedEvent;
  test.beforeEach(async ({ request }) => {
    ev = await createEvent(request, 'E2E form', FORM);
  });
  test.afterEach(async ({ request }) => deleteEvent(request, ev));

  for (const size of SIZES) {
    test(`US-050-AC4: at ${size.width}×${size.height} every control of the builder is inside the window width and nothing scrolls sideways`, async ({ page }) => {
      await page.setViewportSize(size);
      await openEvent(page, ev.name);
      await expect(page.getByRole('textbox', { name: 'Form title' })).toBeVisible();
      await page.getByTestId('question-card').nth(1).getByRole('button', { name: /^2\./ }).click();
      await expect(page.getByRole('button', { name: '+ Add option' })).toBeVisible();
      await expectNoSidewaysScroll(page, size.width, 'Builder');
      await expect(page.getByRole('button', { name: 'Start collecting responses' })).toBeVisible();
    });

    test(`US-050-AC4: at ${size.width}×${size.height} every control of Event live is visible inside the window`, async ({ page, request }) => {
      await page.setViewportSize(size);
      await startEvent(request, ev);
      await mockEventFeed(page, feedOpen());
      await decorateItem(page);
      await openEvent(page, ev.name);
      await expect(page.getByTestId('respondent-count')).toHaveText('38');
      for (const [role, name] of [
        ['link', 'All classes and events'],
        ['button', 'Stop session'],
        ['button', 'Show QR code'],
        ['button', 'Edit questions'],
        ['button', 'Open spreadsheet'],
        ['button', 'More'],
      ] as const) {
        const box = (await page.getByRole(role, { name }).boundingBox())!;
        expect(box, name).not.toBeNull();
        expect(box.x, `${name} left`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${name} right`).toBeLessThanOrEqual(size.width);
        expect(box.y + box.height, `${name} bottom`).toBeLessThanOrEqual(size.height);
      }
      await expectNoSidewaysScroll(page, size.width, 'Event live');
      await expect(page.getByText('Latest response at 7:48 pm')).toBeVisible();
    });
  }

  test('US-045-AC1/AC2: typing is saved once on the real relay and survives a reload; the header reads Saving… then All changes saved', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PUT' && r.url().includes('/form')) sent.push(r.postData() ?? '');
    });
    await openEvent(page, ev.name);
    await page.getByTestId('question-card').first().getByRole('button', { name: /^1\./ }).click();
    const box = page.getByRole('textbox', { name: 'Question text' });
    await box.fill('');
    await box.pressSequentially('How was dinner?', { delay: 40 });
    await expect(page.getByText('All changes saved')).toBeVisible();
    expect(sent, 'one PUT for the whole run of keystrokes').toHaveLength(1);
    const body = JSON.parse(sent[0]!) as { questions: Array<{ text: string }> };
    expect(body.questions[0]!.text).toBe('How was dinner?');
    await openEvent(page, ev.name);
    await expect(page.getByTestId('question-card').first()).toContainText('1. How was dinner?');
  });

  test('US-021-AC4 / US-048 / US-050: Start from the builder opens Event live on the real relay; a phone response shows +1 and the latest time; Stop shows the banner; Edit questions opens the builder', async ({ page, request }) => {
    await openEvent(page, ev.name);
    await page.getByRole('button', { name: 'Start collecting responses' }).click();
    await expect(page.getByText('Collecting responses')).toBeVisible();
    await expect(page.getByTestId('respondent-count')).toHaveText('0');
    await expect(page.getByTestId('count-badge')).toHaveCount(0);
    await expect(page.getByText(/Latest response at/)).toHaveCount(0);
    await submitResponse(request, ev, 'Secret feedback ANSWER');
    await expect(page.getByTestId('respondent-count')).toHaveText('1', { timeout: 10_000 });
    await expect(page.getByText('respondent so far')).toBeVisible();
    await expect(page.getByText(/^Latest response at \d{1,2}:\d{2} (am|pm)$/)).toBeVisible();
    expect(await page.evaluate(() => document.body.innerText)).not.toContain('Secret feedback ANSWER');
    await expect(page.getByRole('button', { name: 'Edit questions' })).toBeDisabled();
    await page.getByRole('button', { name: 'Stop session' }).click();
    await expect(page.getByText(/Session stopped\. Phones that scan the QR code see/)).toBeVisible();
    await expect(page.getByTestId('respondent-count')).toHaveText('1');
    await page.getByRole('button', { name: 'Edit questions' }).click();
    await expect(page.getByRole('textbox', { name: 'Form title' })).toBeVisible();
  });
});

test.describe('count badge motion', () => {
  let ev: CreatedEvent;
  test.beforeEach(async ({ request }) => {
    ev = await createEvent(request, 'E2E badge', FORM);
    await startEvent(request, ev);
  });
  test.afterEach(async ({ request }) => deleteEvent(request, ev));

  for (const reduced of [true, false]) {
    test(`US-048-AC4: with reduced motion ${reduced ? 'requested' : 'not requested'} the +N badge ${reduced ? 'has no animation' : 'animates'}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      const feed = feedOpen({ count: 5 });
      await mockEventFeed(page, feed);
      await openEvent(page, ev.name);
      await expect(page.getByTestId('respondent-count')).toHaveText('5');
      await expect(page.getByTestId('count-badge')).toHaveCount(0);
      feed.count = 8;
      const badge = page.getByTestId('count-badge');
      await expect(badge).toHaveText('+3', { timeout: 10_000 });
      const name = await badge.evaluate((el) => getComputedStyle(el).animationName);
      if (reduced) expect(name).toBe('none');
      else expect(name).not.toBe('none');
      await expect(badge).toHaveCount(0, { timeout: 5000 });
    });
  }
});

test.describe('axe', () => {
  let ev: CreatedEvent;
  test.beforeEach(async ({ request }) => {
    ev = await createEvent(request, 'E2E axe', FORM);
  });
  const startIt = (request: Parameters<typeof startEvent>[0]) => startEvent(request, ev);
  test.afterEach(async ({ request }) => deleteEvent(request, ev));

  test('US-032-AC3 (event): axe finds no contrast or label violations on the builder with a choice question selected', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openEvent(page, ev.name);
    await page.getByTestId('question-card').nth(1).getByRole('button', { name: /^2\./ }).click();
    await expect(page.getByRole('button', { name: '+ Add option' })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  for (const [label, feed] of [
    ['open', feedOpen()],
    ['stopped', feedOpen({ open: false })],
  ] as const) {
    test(`US-032-AC3 (event): axe finds no contrast or label violations on Event live (${label})`, async ({ page, request }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await startIt(request);
      await mockEventFeed(page, feed);
      await decorateItem(page);
      await openEvent(page, ev.name);
      await expect(page.getByTestId('respondent-count')).toHaveText('38');
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
