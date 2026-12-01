import { expect, test, type Page } from '@playwright/test';
import { EVENT_CODE, EVENT_ID, EVENT_NAME, FORM_QUESTIONS, SITTING, bar, created, draftOf, errorBody, eventBody, liveCount, mockItem, onSubmit, pauseClock } from './helpers.ts';

const submitBtn = (page: Page, name = 'Submit') => page.getByRole('button', { name });
const hear = (page: Page, option: string) => page.getByRole('radio', { name: option });
const nameField = (page: Page) => page.getByLabel('Your name (optional)');
const paragraph = (page: Page) => page.getByLabel('What did you enjoy most about the evening?');
const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const q = (id: string, text: string, type: string, required: boolean, options: string[] = []) => ({ id, text, type, required, options });

async function fill(page: Page) {
  await hear(page, 'Social media').check();
  await page.getByRole('checkbox', { name: 'Dinner' }).check();
  await paragraph(page).fill('Loved it');
  await nameField(page).fill('Aisha');
}

async function expectFilled(page: Page) {
  await expect(hear(page, 'Social media')).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Dinner' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Performance' })).not.toBeChecked();
  await expect(paragraph(page)).toHaveValue('Loved it');
  await expect(nameField(page)).toHaveValue('Aisha');
}

test.describe('US-058 thank you (B12)', () => {
  test('US-058-AC1: success shows B12 with the form title and "You can close this page."', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await bar(page, 'Event feedback');
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await expect(page.getByText(`Your feedback for ${EVENT_NAME} has been recorded.`)).toBeVisible();
    await expect(page.getByText('You can close this page.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Send another response' })).toHaveCount(0);
  });

  test('US-058-AC2: revisiting the same code in the same sitting shows B12 "already shared" with "Send another response", which opens an empty form', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await expect(page.getByText('You already shared feedback for this session.')).toBeVisible();
    await page.getByRole('link', { name: 'Send another response' }).click();
    await expect(page.getByRole('heading', { name: EVENT_NAME })).toBeVisible();
    await expect(hear(page, 'Social media')).not.toBeChecked();
    await expect(paragraph(page)).toHaveValue('');
    await expect(nameField(page)).toHaveValue('');
    // a new submissionId for the new response
    await hear(page, 'Other').check();
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(seen).toHaveLength(2);
    expect(seen[1]!.body.submissionId).not.toBe(seen[0]!.body.submissionId);
  });

  test('US-058-AC3: in a later sitting the empty form shows', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await page.unroute(`**/api/public/items/${EVENT_CODE}`);
    await mockItem(page, EVENT_CODE, 200, { ...eventBody(), sittingId: 'st_later0000000000000002' });
    await page.reload();
    await expect(page.getByRole('heading', { name: EVENT_NAME })).toBeVisible();
    await expect(page.getByText('You already shared feedback for this session.')).toHaveCount(0);
    await expect(hear(page, 'Social media')).not.toBeChecked();
    await expect(submitBtn(page)).toBeVisible();
  });
});

test.describe('US-059 event not open (B14)', () => {
  test('US-059-AC1: open:false shows B14 with the event name and the instruction', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody(false));
    await page.goto(`/f/${EVENT_CODE}`);
    await bar(page, 'Event feedback');
    await expect(page.getByRole('heading', { name: 'Not open right now' })).toBeVisible();
    await expect(page.getByText(EVENT_NAME, { exact: true })).toBeVisible();
    await expect(page.getByText('This feedback form is not collecting responses right now. Ask the host to open it, then scan again.')).toBeVisible();
    await expect(submitBtn(page)).toHaveCount(0);
  });

  test('US-059-AC2: a SESSION_CLOSED submit shows B14 and keeps the answers; reopened, answers return for questions with the same ID and type', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, (route) => route.fulfill(json(409, errorBody('SESSION_CLOSED', 'This session has ended.'))));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Not open right now' })).toBeVisible();
    const kept = (await draftOf(page, EVENT_CODE))!;
    expect(kept.answers.fq_aaaaaaaaaaaaaaaaaaa2).toBe('Social media');
    // the host opens it again with one question changed to another type and one removed
    await page.unroute(`**/api/public/items/${EVENT_CODE}`);
    const changed = FORM_QUESTIONS.filter((x) => x.id !== 'fq_aaaaaaaaaaaaaaaaaaa3').map((x) => (x.id === 'fq_aaaaaaaaaaaaaaaaaaa5' ? { ...x, type: 'paragraph' } : x));
    await mockItem(page, EVENT_CODE, 200, eventBody(true, changed));
    await page.reload();
    await expect(hear(page, 'Social media')).toBeChecked();
    await expect(paragraph(page)).toHaveValue('Loved it');
    await expect(page.getByLabel('Your name (optional)')).toHaveValue(''); // same id, other type: cleared
    await expect(page.getByRole('checkbox')).toHaveCount(0);
  });
});

test.describe('US-060 submit failed, answers kept (B18)', () => {
  test('US-060-AC1: a network error shows B18 with the banner, the answers intact and "Submit again"', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, (route) => route.abort('failed'));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await bar(page, 'Event feedback');
    await expect(page.getByText('Not submitted.')).toBeVisible();
    await expect(page.getByText('No connection. Your answers are still here. Tap Submit again when you are back online.')).toBeVisible();
    await expectFilled(page);
    await expect(submitBtn(page, 'Submit again')).toBeEnabled();
  });

  test('US-060-AC1: a request with no answer for 10 seconds counts as a network error (and not before)', async ({ page }) => {
    await pauseClock(page);
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, () => new Promise<void>(() => undefined));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(submitBtn(page, 'Sending…')).toBeDisabled();
    await page.clock.runFor(9_900);
    await expect(page.getByText('Not submitted.')).toHaveCount(0);
    await page.clock.runFor(200);
    await expect(page.getByText('No connection. Your answers are still here. Tap Submit again when you are back online.')).toBeVisible();
    await expectFilled(page);
  });

  test('US-060-AC2: Submit again reuses the submissionId; the first attempt landed but its response was lost, so the relay returns 200 and one row exists (real relay)', async ({ page, request }) => {
    const before = await liveCount(request, EVENT_ID);
    const statuses: number[] = [];
    page.on('response', (r) => r.url().endsWith('/submissions') && statuses.push(r.status()));
    const seen = await onSubmit(page, EVENT_CODE, async (route, n) => {
      if (n === 1) {
        await route.fetch();
        await route.abort('failed');
      } else await route.continue();
    });
    await page.goto(`/f/${EVENT_CODE}`);
    await hear(page, 'Friend or family').check();
    await nameField(page).fill(`Lost ${Math.random()}`);
    await submitBtn(page).click();
    await expect(page.getByText('Not submitted.')).toBeVisible();
    await submitBtn(page, 'Submit again').click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(seen).toHaveLength(2);
    expect(seen[1]!.body.submissionId).toBe(seen[0]!.body.submissionId);
    expect(statuses).toEqual([200]);
    expect((await liveCount(request, EVENT_ID)).count).toBe(before.count + 1);
  });

  test('US-060-AC3: answers are saved to session storage on change and restored on reload', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await expect.poll(async () => (await draftOf(page, EVENT_CODE))?.answers.fq_aaaaaaaaaaaaaaaaaaa5).toBe('Aisha');
    const id = (await draftOf(page, EVENT_CODE))!.submissionId;
    await page.reload();
    await expectFilled(page);
    expect((await draftOf(page, EVENT_CODE))!.submissionId).toBe(id);
  });

  test('US-060-AC4: a 429 shows the wait message with "Submit again" and keeps the answers', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, (route) => route.fulfill(json(429, errorBody('RATE_LIMITED', 'Too many requests.', { retryAfter: 30 }))));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(page.getByText("You're sending a lot. Wait a minute, then tap Submit again.")).toBeVisible();
    await expectFilled(page);
    await expect(submitBtn(page, 'Submit again')).toBeVisible();
  });

  for (const status of [500, 503]) {
    test(`US-060-AC4: a ${status} shows B18 with "Error: server returned ${status}" and "Submit again"`, async ({ page }) => {
      await mockItem(page, EVENT_CODE, 200, eventBody());
      await onSubmit(page, EVENT_CODE, (route) => route.fulfill(json(status, errorBody('INTERNAL', 'boom'))));
      await page.goto(`/f/${EVENT_CODE}`);
      await fill(page);
      await submitBtn(page).click();
      await expect(page.getByText('Not submitted.')).toBeVisible();
      await expect(page.getByRole('alert')).toHaveText('Not submitted. No connection. Your answers are still here. Tap Submit again when you are back online.');
      await expect(page.getByText(`Error: server returned ${status}`)).toBeVisible();
      await expectFilled(page);
      await expect(submitBtn(page, 'Submit again')).toBeVisible();
    });
  }

  test('US-060-AC4 / US-055-AC5: a 422 shows the relay\'s message and keeps the answers', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, (route) => route.fulfill(json(422, errorBody('VALIDATION', 'One answer has a problem.'))));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(page.getByText('One answer has a problem.')).toBeVisible();
    await expectFilled(page);
  });
});

test.describe('US-061 form changed since loaded', () => {
  test('US-061-AC2: FORM_CHANGED shows the message and "Load new version"; loading keeps answers with the same ID and type and clears the rest', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await onSubmit(page, EVENT_CODE, (route) => route.fulfill(json(409, errorBody('FORM_CHANGED', 'Relay wording that the phone must not show.'))));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await expect(page.getByText('This form was updated. Load the new version to continue.')).toBeVisible();
    await expect(page.getByText('Relay wording that the phone must not show.')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Load new version' })).toBeVisible();
    await expectFilled(page);
    const next = [
      ...FORM_QUESTIONS.filter((x) => x.id !== 'fq_aaaaaaaaaaaaaaaaaaa3').map((x) => (x.id === 'fq_aaaaaaaaaaaaaaaaaaa5' ? { ...x, type: 'paragraph' } : x)),
      q('fq_new', 'A brand new question', 'short', false),
    ];
    await page.unroute(`**/api/public/items/${EVENT_CODE}`);
    await mockItem(page, EVENT_CODE, 200, { ...eventBody(true, next), sittingId: 'st_new00000000000000003' });
    await page.getByRole('button', { name: 'Load new version' }).click();
    await expect(page.getByLabel('A brand new question')).toBeVisible();
    await expect(hear(page, 'Social media')).toBeChecked();
    await expect(paragraph(page)).toHaveValue('Loved it');
    await expect(page.getByLabel('Your name (optional)')).toHaveValue('');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByText('This form was updated.')).toHaveCount(0);
  });

  test('US-061-AC2: after loading, the next Submit posts the new sittingId', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    const seen = await onSubmit(page, EVENT_CODE, (route, n) => (n === 1 ? route.fulfill(json(409, errorBody('FORM_CHANGED', 'x'))) : created(route)));
    await page.goto(`/f/${EVENT_CODE}`);
    await fill(page);
    await submitBtn(page).click();
    await page.unroute(`**/api/public/items/${EVENT_CODE}`);
    await mockItem(page, EVENT_CODE, 200, { ...eventBody(), sittingId: 'st_new00000000000000003' });
    await page.getByRole('button', { name: 'Load new version' }).click();
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(seen[0]!.body.sittingId).toBe(SITTING);
    expect(seen[1]!.body.sittingId).toBe('st_new00000000000000003');
  });
});
