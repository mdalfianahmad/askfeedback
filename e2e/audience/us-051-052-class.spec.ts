import { expect, test } from '@playwright/test';
import { CLASS_CODE, CLASS_NAME, BRICK, MUTED, bar, classBody, created, draftOf, mockItem, onSubmit, rgb, setValue } from './helpers.ts';

const box = (page: import('@playwright/test').Page) => page.getByLabel('Your question');
const counter = (page: import('@playwright/test').Page) => page.locator('.counter');

test.describe('US-051 ask a question (B9)', () => {
  test('US-051-AC1: /c/MN4K7Q calls the public route and shows B9 with its exact text', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => r.url().includes('/api/') && asked.push(`${r.method()} ${new URL(r.url()).pathname}`));
    await page.goto(`/c/${CLASS_CODE}`);
    await bar(page, 'Class Q&A');
    await expect(page.getByRole('heading', { name: CLASS_NAME })).toBeVisible();
    await expect(page.getByText('Ask your question. The host sees it right away. No name needed.')).toBeVisible();
    await expect(box(page)).toBeVisible();
    await expect(box(page)).toHaveAttribute('placeholder', 'Type here');
    await expect(page.getByText('Keep it to one question.')).toBeVisible();
    await expect(counter(page)).toHaveText('0 / 300');
    await expect(page.getByRole('button', { name: 'Send question' })).toBeVisible();
    expect(asked).toEqual([`GET /api/public/items/${CLASS_CODE}`]);
  });

  test('US-051-AC2: Send question is disabled until the text has a non-space character', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    const send = page.getByRole('button', { name: 'Send question' });
    await expect(send).toBeDisabled();
    await box(page).fill('   \n  ');
    await expect(send).toBeDisabled();
    await box(page).fill('  x ');
    await expect(send).toBeEnabled();
    await box(page).fill('  ');
    await expect(send).toBeDisabled();
  });

  test('US-051-AC3: Send posts {submissionId, sittingId, text} with X-Device-Id; the id exists from when composing starts', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    const seen = await onSubmit(page, CLASS_CODE, created);
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('What is consideration?');
    const draftId = (await draftOf(page, CLASS_CODE))!.submissionId;
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0]!.body).sort()).toEqual(['sittingId', 'submissionId', 'text']);
    expect(seen[0]!.body.text).toBe('What is consideration?');
    expect(seen[0]!.body.sittingId).toBe(classBody().sittingId);
    expect(seen[0]!.body.submissionId).toMatch(/^[0-9a-f]{32}$/);
    expect(seen[0]!.body.submissionId).toBe(draftId);
    expect(seen[0]!.deviceId).toMatch(/^[0-9a-f]{32}$/);
    expect(seen[0]!.authorization).toBeUndefined();
  });

  test('US-051-AC3: the same device ID is sent on every request and survives a reload', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    const seen = await onSubmit(page, CLASS_CODE, created);
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('first');
    await page.getByRole('button', { name: 'Send question' }).click();
    await page.getByRole('button', { name: 'Ask another question' }).click();
    await page.reload();
    await box(page).fill('second');
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(seen).toHaveLength(2);
    expect(seen[0]!.deviceId).toBe(seen[1]!.deviceId);
  });

  test('US-051-AC4: while sending the button reads "Sending…" and is disabled; a double tap sends one request', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const seen = await onSubmit(page, CLASS_CODE, async (route) => {
      await gate;
      await created(route);
    });
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('One question');
    await page.getByRole('button', { name: 'Send question' }).dblclick();
    const sending = page.getByRole('button', { name: 'Sending…' });
    await expect(sending).toBeDisabled();
    await expect.poll(() => seen.length).toBe(1);
    release();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(seen).toHaveLength(1);
  });

  test('US-051-AC5: a 201 shows B10', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, created);
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('Question for 201');
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
  });

  test('US-051-AC5: a 200 (repeat) shows B10', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await onSubmit(page, CLASS_CODE, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"received"}' }));
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('Question for 200');
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
  });

  test('US-051-AC5: against the real relay a send gets 201 and shows B10', async ({ page }) => {
    const statuses: number[] = [];
    page.on('response', (r) => r.url().endsWith('/submissions') && statuses.push(r.status()));
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill(`Real relay question ${Math.random()}`);
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(statuses).toEqual([201]);
  });

  test('US-051-AC6: the text area is at least 16 px and labelled for screen readers', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    const size = await box(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(16);
    await expect(page.getByRole('textbox', { name: 'Your question' })).toBeVisible();
    expect(await box(page).evaluate((el) => (el as HTMLTextAreaElement).labels?.length)).toBe(1);
  });
});

test.describe('US-052 300-character limit', () => {
  test('US-052-AC1: the counter updates on every input and counts code points ("👍" is 1)', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).pressSequentially('abc');
    await expect(counter(page)).toHaveText('3 / 300');
    await box(page).press('Backspace');
    await expect(counter(page)).toHaveText('2 / 300');
    await box(page).fill('👍');
    await expect(counter(page)).toHaveText('1 / 300');
    await box(page).fill('👍👍👍 a');
    await expect(counter(page)).toHaveText('5 / 300');
  });

  test('US-052-AC2: at 300, further typing has no effect', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('a'.repeat(300));
    await expect(counter(page)).toHaveText('300 / 300');
    await box(page).press('End');
    await box(page).press('b');
    await box(page).press('😀').catch(() => undefined);
    await expect(box(page)).toHaveValue('a'.repeat(300));
    await expect(counter(page)).toHaveText('300 / 300');
  });

  test('US-052-AC2: pasting 500 characters keeps the first 300 and shows "Trimmed to 300 characters."', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    const text = Array.from({ length: 500 }, (_, i) => String.fromCharCode(97 + (i % 26))).join('');
    await box(page).fill(text);
    await expect(box(page)).toHaveValue(text.slice(0, 300));
    await expect(counter(page)).toHaveText('300 / 300');
    await expect(page.getByText('Trimmed to 300 characters.')).toBeVisible();
    // the notice goes away once the text is edited under the limit
    await box(page).fill('short');
    await expect(page.getByText('Trimmed to 300 characters.')).toHaveCount(0);
  });

  test('US-052-AC2: a paste of emoji is cut on a code-point boundary, never mid-pair', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('👍'.repeat(400));
    expect(await box(page).inputValue()).toBe('👍'.repeat(300));
    await expect(counter(page)).toHaveText('300 / 300');
  });

  test('US-052-AC3: the counter turns brick from 280', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('a'.repeat(279));
    expect(await rgb(page, '.counter')).toBe(MUTED);
    await box(page).fill('a'.repeat(280));
    expect(await rgb(page, '.counter')).toBe(BRICK);
    await box(page).fill('a'.repeat(300));
    expect(await rgb(page, '.counter')).toBe(BRICK);
    await box(page).fill('a'.repeat(100));
    expect(await rgb(page, '.counter')).toBe(MUTED);
  });

  test('US-052-AC4: during IME composition the text is not cut; the limit applies at composition end', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    const sel = 'textarea';
    await box(page).fill('a'.repeat(298));
    await setValue(page, sel, 'a'.repeat(298) + 'ni hao ma', ['compositionstart', 'input']);
    expect(await box(page).inputValue()).toBe('a'.repeat(298) + 'ni hao ma');
    await expect(page.getByText('Trimmed to 300 characters.')).toHaveCount(0);
    await setValue(page, sel, 'a'.repeat(298) + '你好吗', ['input']);
    expect(await box(page).inputValue()).toBe('a'.repeat(298) + '你好吗');
    await setValue(page, sel, '', ['compositionend']);
    expect(await box(page).inputValue()).toBe('a'.repeat(298) + '你好');
    await expect(counter(page)).toHaveText('300 / 300');
    await expect(page.getByText('Trimmed to 300 characters.')).toBeVisible();
  });

  test('US-052-AC4: a composition that stays within the limit is kept whole', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE}`);
    await setValue(page, 'textarea', '你好', ['compositionstart', 'input', 'compositionend']);
    expect(await box(page).inputValue()).toBe('你好');
    await expect(counter(page)).toHaveText('2 / 300');
  });

  test('US-052-AC2: the relay agrees on the boundary: 300 emoji (600 UTF-16 units) are accepted with a 201', async ({ page }) => {
    const statuses: number[] = [];
    page.on('response', (r) => r.url().endsWith('/submissions') && statuses.push(r.status()));
    await page.goto(`/c/${CLASS_CODE}`);
    await box(page).fill('👍'.repeat(300));
    await expect(counter(page)).toHaveText('300 / 300');
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    expect(statuses).toEqual([201]);
  });
});
