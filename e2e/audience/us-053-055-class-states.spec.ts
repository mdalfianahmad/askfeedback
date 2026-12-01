import { expect, test, type Page } from '@playwright/test';
import { CLASS_CODE, CLASS_ID, CLASS_NAME, bar, classBody, created, draftOf, errorBody, liveCount, mockItem, onSubmit, pauseClock } from './helpers.ts';

const box = (page: Page) => page.getByLabel('Your question');
const sendBtn = (page: Page, name = 'Send question') => page.getByRole('button', { name });
const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function openAndSend(page: Page, text: string, name = 'Send question') {
  await page.goto(`/c/${CLASS_CODE}`);
  await box(page).fill(text);
  await sendBtn(page, name).click();
}

test.describe('US-053 question sent (B10)', () => {
  test('US-053-AC1: B10 shows "Question sent", the anonymity line and "Ask another question"', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, created);
    await openAndSend(page, 'Hello');
    await bar(page, 'Class Q&A');
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    await expect(page.getByText('The host can see it now. Your question stays anonymous.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask another question' })).toBeVisible();
  });

  test('US-053-AC2: Ask another question shows an empty box, "0 / 300" and a new submissionId', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    const seen = await onSubmit(page, CLASS_CODE, created);
    await openAndSend(page, 'First');
    await page.getByRole('button', { name: 'Ask another question' }).click();
    await expect(box(page)).toHaveValue('');
    await expect(page.locator('.counter')).toHaveText('0 / 300');
    const fresh = (await draftOf(page, CLASS_CODE))!;
    expect(fresh.text).toBe('');
    expect(fresh.submissionId).toMatch(/^[0-9a-f]{32}$/);
    expect(fresh.submissionId).not.toBe(seen[0]!.body.submissionId);
    await box(page).fill('Second');
    await sendBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(seen[1]!.body.submissionId).toBe(fresh.submissionId);
    expect(seen[1]!.body.submissionId).not.toBe(seen[0]!.body.submissionId);
  });

  test('US-053-AC3: the browser back button after sending does not resend', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    const seen = await onSubmit(page, CLASS_CODE, created);
    await page.goto('/x/nothing');
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('Only once');
    await sendBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/x\/nothing$/);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`/c/${CLASS_CODE}$`));
    await expect(page.locator('.bar')).toHaveText('Class Q&A');
    await page.reload();
    await expect(box(page)).toHaveValue('');
    expect(seen).toHaveLength(1);
  });

  test('US-053-AC4: the saved draft is cleared on success', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, created);
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('To be cleared');
    await expect.poll(async () => (await draftOf(page, CLASS_CODE))?.text).toBe('To be cleared');
    await sendBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(await draftOf(page, CLASS_CODE)).toBeNull();
    await page.reload();
    await expect(box(page)).toHaveValue('');
  });
});

test.describe('US-054 class not open (B13)', () => {
  test('US-054-AC1: open:false shows B13 with the class name and the instruction', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody(false));
    await page.goto(`/c/${CLASS_CODE}`);
    await bar(page, 'Class Q&A');
    await expect(page.getByRole('heading', { name: 'Not open right now' })).toBeVisible();
    await expect(page.getByText(CLASS_NAME, { exact: true })).toBeVisible();
    await expect(page.getByText('The host has not started this session yet, or it has ended. Ask the host to open it, then scan again.')).toBeVisible();
    await expect(page.getByLabel('Your question')).toHaveCount(0);
  });

  test('US-054-AC2: a 409 SESSION_CLOSED shows B13, keeps the draft, and a reload after the host restarts restores it', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, (route) => route.fulfill(json(409, errorBody('SESSION_CLOSED', 'This session has ended.'))));
    await openAndSend(page, 'Keep me please');
    await expect(page.getByRole('heading', { name: 'Not open right now' })).toBeVisible();
    const kept = (await draftOf(page, CLASS_CODE))!;
    expect(kept.text).toBe('Keep me please');
    await page.reload();
    await expect(box(page)).toHaveValue('Keep me please');
    await expect(page.locator('.counter')).toHaveText('14 / 300');
    expect((await draftOf(page, CLASS_CODE))!.submissionId).toBe(kept.submissionId);
  });
});

test.describe('US-055 send failed, text kept (B16)', () => {
  const TEXT = 'Does the same rule apply to online contracts?';

  test('US-055-AC1: a network error shows B16 with the text, the counter and "Send again"', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, (route) => route.abort('failed'));
    await openAndSend(page, TEXT);
    await bar(page, 'Class Q&A');
    await expect(page.getByText('Not sent.')).toBeVisible();
    await expect(page.getByText('No connection. Your question is still here. Tap Send again when you are back online.')).toBeVisible();
    await expect(box(page)).toHaveValue(TEXT);
    await expect(page.locator('.counter')).toHaveText(`${[...TEXT].length} / 300`);
    await expect(sendBtn(page, 'Send again')).toBeEnabled();
  });

  test('US-055-AC1: a request with no answer for 10 seconds counts as a network error (and not before)', async ({ page }) => {
    await pauseClock(page);
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, () => new Promise<void>(() => undefined));
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill(TEXT);
    await sendBtn(page).click();
    await expect(sendBtn(page, 'Sending…')).toBeDisabled();
    await page.clock.runFor(9_900);
    await expect(page.getByText('Not sent.')).toHaveCount(0);
    await page.clock.runFor(200);
    await expect(page.getByText('No connection. Your question is still here. Tap Send again when you are back online.')).toBeVisible();
    await expect(box(page)).toHaveValue(TEXT);
  });

  test('US-055-AC1: a retry reuses the same submissionId', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    const seen = await onSubmit(page, CLASS_CODE, (route, n) => (n === 1 ? route.abort('failed') : created(route)));
    await openAndSend(page, TEXT);
    await sendBtn(page, 'Send again').click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(seen).toHaveLength(2);
    expect(seen[1]!.body.submissionId).toBe(seen[0]!.body.submissionId);
  });

  test('US-055-AC2: the response is lost after the relay accepted it; Send again with the same submissionId gets 200 and exactly one submission exists (real relay)', async ({ page, request }) => {
    const text = `Lost response ${Math.random().toString(36).slice(2)}`;
    const before = await liveCount(request, CLASS_ID);
    const statuses: number[] = [];
    page.on('response', (r) => r.url().endsWith('/submissions') && statuses.push(r.status()));
    const seen = await onSubmit(page, CLASS_CODE, async (route, n) => {
      if (n === 1) {
        await route.fetch(); // the relay receives and stores it …
        await route.abort('failed'); // … but the phone never sees the answer
      } else await route.continue();
    });
    await openAndSend(page, text);
    await expect(page.getByText('Not sent.')).toBeVisible();
    await sendBtn(page, 'Send again').click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(seen).toHaveLength(2);
    expect(seen[1]!.body.submissionId).toBe(seen[0]!.body.submissionId);
    expect(statuses).toEqual([200]);
    const after = await liveCount(request, CLASS_ID);
    expect(after.count).toBe(before.count + 1);
    expect(after.texts.filter((t) => t === text)).toHaveLength(1);
  });

  test('US-055-AC3: the draft is saved to session storage 300 ms after each change', async ({ page }) => {
    await pauseClock(page);
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('abc');
    await page.clock.runFor(299);
    expect((await draftOf(page, CLASS_CODE))!.text).toBe('');
    await page.clock.runFor(2);
    expect((await draftOf(page, CLASS_CODE))!.text).toBe('abc');
    // each change restarts the wait
    await box(page).fill('abcd');
    await page.clock.runFor(200);
    await box(page).fill('abcde');
    await page.clock.runFor(200);
    expect((await draftOf(page, CLASS_CODE))!.text).toBe('abc');
    await page.clock.runFor(150);
    expect((await draftOf(page, CLASS_CODE))!.text).toBe('abcde');
  });

  test('US-055-AC3: reloading the page restores the text and the counter', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('Draft that survives 👍');
    await expect.poll(async () => (await draftOf(page, CLASS_CODE))?.text).toBe('Draft that survives 👍');
    await page.reload();
    await expect(box(page)).toHaveValue('Draft that survives 👍');
    await expect(page.locator('.counter')).toHaveText('21 / 300');
  });

  test('US-055-AC4: a 429 shows the wait message and keeps the text', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, (route) => route.fulfill(json(429, errorBody('RATE_LIMITED', 'Too many requests.', { retryAfter: 30 }))));
    await openAndSend(page, TEXT);
    await expect(page.getByText("You're sending a lot. Wait a minute, then tap Send again.")).toBeVisible();
    await expect(box(page)).toHaveValue(TEXT);
    await expect(sendBtn(page, 'Send again')).toBeEnabled();
  });

  test('US-055-AC5: a 422 shows the relay\'s message and keeps the text', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, (route) => route.fulfill(json(422, errorBody('VALIDATION', 'That question has a problem the relay describes.'))));
    await openAndSend(page, TEXT);
    await expect(page.getByText('That question has a problem the relay describes.')).toBeVisible();
    await expect(box(page)).toHaveValue(TEXT);
  });

  for (const status of [500, 502, 503]) {
    test(`US-055-AC6: a ${status} shows B16 with "Error: server returned ${status}"`, async ({ page }) => {
      await mockItem(page, CLASS_CODE, 200, classBody());
      await onSubmit(page, CLASS_CODE, (route) => route.fulfill(json(status, errorBody('INTERNAL', 'boom'))));
      await openAndSend(page, TEXT);
      await expect(page.getByText('Not sent.')).toBeVisible();
      await expect(page.getByRole('alert')).toHaveText('Not sent. No connection. Your question is still here. Tap Send again when you are back online.');
      await expect(page.getByText(`Error: server returned ${status}`)).toBeVisible();
      await expect(box(page)).toHaveValue(TEXT);
      await expect(sendBtn(page, 'Send again')).toBeVisible();
    });
  }
});
