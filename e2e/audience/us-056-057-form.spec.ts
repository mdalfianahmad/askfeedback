import { expect, test, type Page } from '@playwright/test';
import { BRICK, EVENT_CODE, EVENT_NAME, FORM_QUESTIONS, MUTED, SITTING, bar, created, draftOf, eventBody, mockItem, onSubmit, rgb } from './helpers.ts';

const submitBtn = (page: Page, name = 'Submit') => page.getByRole('button', { name });
const paragraph = (page: Page) => page.getByLabel('What did you enjoy most about the evening?');
const changes = (page: Page) => page.getByLabel('Anything we should change next time?');
const nameField = (page: Page) => page.getByLabel('Your name (optional)');
const hear = (page: Page, option: string) => page.getByRole('radio', { name: option });

const q = (id: string, text: string, type: string, required: boolean, options: string[] = []) => ({ id, text, type, required, options });

test.describe('US-056 feedback form (B11)', () => {
  test('US-056-AC1: shows B11 in order with each control type, asterisks and "Pick one answer."', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await page.goto(`/f/${EVENT_CODE}`);
    await bar(page, 'Event feedback');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(EVENT_NAME);
    await expect(page.getByText('Thank you for joining us. Your answers help us plan the next one.')).toBeVisible();
    await expect(page.getByText('* Required')).toBeVisible();
    const order = await page.locator('main .card:not(.head) :is(.label)').allTextContents();
    expect(order.map((t) => t.replace(/\s*\*.*$/, '').replace(/\s*\(required\)$/, ''))).toEqual(FORM_QUESTIONS.map((x) => x.text));
    await expect(page.getByRole('radio')).toHaveCount(4);
    await expect(page.getByRole('checkbox')).toHaveCount(3);
    await expect(page.locator('textarea')).toHaveCount(2);
    await expect(page.locator('input[type=text]')).toHaveCount(1);
    await expect(page.locator('.star')).toHaveCount(1);
    await expect(page.locator('.card', { hasText: 'How did you hear about this event?' }).locator('.star')).toHaveText('*');
    await expect(page.getByText('Pick one answer.')).toHaveCount(1);
    await expect(submitBtn(page)).toBeVisible();
  });

  test('US-056-AC1: the real relay serves the same form for /f/RT8W3H', async ({ page }) => {
    await page.goto(`/f/${EVENT_CODE}`);
    await bar(page, 'Event feedback');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(EVENT_NAME);
    for (const t of FORM_QUESTIONS.map((x) => x.text)) await expect(page.getByText(t, { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(4);
  });

  test('US-056-AC2: each choice group is a fieldset with a legend; each input has a label', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await page.goto(`/f/${EVENT_CODE}`);
    await expect(page.locator('fieldset')).toHaveCount(2);
    const legends = await page.locator('fieldset > legend').allTextContents();
    expect(legends.map((t) => t.replace(/\s*\*.*$/, '').replace(/\s*\(required\)$/, ''))).toEqual(['How did you hear about this event?', 'Which parts did you attend?']);
    const unlabelled = await page.locator('input, textarea').evaluateAll((els) => els.filter((e) => ((e as HTMLInputElement).labels?.length ?? 0) === 0).length);
    expect(unlabelled).toBe(0);
    await expect(page.getByRole('radiogroup').or(page.getByRole('group', { name: /How did you hear/ }))).toHaveCount(1);
  });

  test('US-056-AC3: a short answer stops at 300 (paste keeps 300 and says so); the counter shows from 80%', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await page.goto(`/f/${EVENT_CODE}`);
    const field = nameField(page);
    await field.fill('n'.repeat(239));
    await expect(page.locator('.card', { hasText: 'Your name' }).locator('.counter')).toHaveCount(0);
    await field.fill('n'.repeat(240));
    await expect(page.locator('.card', { hasText: 'Your name' }).locator('.counter')).toHaveText('240 / 300');
    await field.fill('n'.repeat(500));
    await expect(field).toHaveValue('n'.repeat(300));
    await expect(page.getByText('Trimmed to 300 characters.')).toBeVisible();
    await field.press('End');
    await field.press('x');
    await expect(field).toHaveValue('n'.repeat(300));
    expect(await rgb(page, '.card:has-text("Your name") .counter')).toBe(BRICK);
  });

  test('US-056-AC3: a paragraph stops at 2000; the counter shows from 1600', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await page.goto(`/f/${EVENT_CODE}`);
    const counter = page.locator('.card', { hasText: 'What did you enjoy most' }).locator('.counter');
    await paragraph(page).fill('p'.repeat(1599));
    await expect(counter).toHaveCount(0);
    await paragraph(page).fill('p'.repeat(1600));
    await expect(counter).toHaveText('1600 / 2000');
    expect(await rgb(page, '.card:has-text("What did you enjoy most") .counter')).toBe(MUTED);
    await paragraph(page).fill('p'.repeat(2600));
    await expect(paragraph(page)).toHaveValue('p'.repeat(2000));
    await expect(counter).toHaveText('2000 / 2000');
    await expect(page.getByText('Trimmed to 2000 characters.')).toBeVisible();
  });

  test('US-056-AC3: an emoji counts as one in a short answer', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    await page.goto(`/f/${EVENT_CODE}`);
    await nameField(page).fill('👍'.repeat(260));
    await expect(page.locator('.card', { hasText: 'Your name' }).locator('.counter')).toHaveText('260 / 300');
  });

  test('US-056-AC4: Submit posts {submissionId, sittingId, answers}: strings for text and choice, an array for checkboxes', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await hear(page, 'Social media').check();
    await page.getByRole('checkbox', { name: 'Silent auction' }).check();
    await page.getByRole('checkbox', { name: 'Dinner' }).check();
    await paragraph(page).fill('  The food was great.  ');
    await nameField(page).fill('Aisha');
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(seen).toHaveLength(1);
    const body = seen[0]!.body;
    expect(Object.keys(body).sort()).toEqual(['answers', 'sittingId', 'submissionId']);
    expect(body.sittingId).toBe(SITTING);
    expect(body.submissionId).toMatch(/^[0-9a-f]{32}$/);
    expect(body.answers).toEqual({
      fq_aaaaaaaaaaaaaaaaaaa1: 'The food was great.',
      fq_aaaaaaaaaaaaaaaaaaa2: 'Social media',
      fq_aaaaaaaaaaaaaaaaaaa3: ['Dinner', 'Silent auction'],
      fq_aaaaaaaaaaaaaaaaaaa4: '',
      fq_aaaaaaaaaaaaaaaaaaa5: 'Aisha',
    });
    expect(seen[0]!.deviceId).toMatch(/^[0-9a-f]{32}$/);
  });

  test('US-056-AC4: a multiple choice allows exactly one; picking another replaces it', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await hear(page, 'Friend or family').check();
    await hear(page, 'Other').check();
    await expect(hear(page, 'Friend or family')).not.toBeChecked();
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect((seen[0]!.body.answers as Record<string, unknown>).fq_aaaaaaaaaaaaaaaaaaa2).toBe('Other');
  });

  test('US-056-AC4: against the real relay a submit gets 201 and shows B12', async ({ page }) => {
    const statuses: number[] = [];
    page.on('response', (r) => r.url().endsWith('/submissions') && statuses.push(r.status()));
    await page.goto(`/f/${EVENT_CODE}`);
    await hear(page, 'Poster or flyer').check();
    await page.getByRole('checkbox', { name: 'Performance' }).check();
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(statuses).toEqual([201]);
  });
});

const longForm = [
  ...Array.from({ length: 6 }, (_, i) => q(`fq_opt${i}`, `Optional paragraph ${i}`, 'paragraph', false)),
  q('fq_req_a', 'First required text', 'short', true),
  q('fq_req_b', 'Second required choice', 'multiple_choice', true, ['Yes', 'No']),
  q('fq_req_c', 'Third required ticks', 'checkboxes', true, ['One', 'Two']),
  ...Array.from({ length: 3 }, (_, i) => q(`fq_end${i}`, `Closing paragraph ${i}`, 'paragraph', false)),
];

test.describe('US-057 required answers', () => {
  test('US-057-AC1: Submit with one required question unanswered sends nothing and says so, singular', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody());
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await submitBtn(page).click();
    await expect(page.getByText('This question is required.')).toHaveCount(1);
    await expect(page.locator('.card', { hasText: 'How did you hear' }).getByText('This question is required.')).toBeVisible();
    await expect(page.getByText('Answer the required question above.', { exact: true })).toBeVisible();
    expect(seen).toHaveLength(0);
  });

  test('US-057-AC1: three missing show three messages, the plural notice, and scroll to the first', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody(true, longForm));
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await submitBtn(page).scrollIntoViewIfNeeded();
    await expect(page.locator('#q-fq_req_a')).not.toBeInViewport();
    await submitBtn(page).click();
    await expect(page.getByText('This question is required.')).toHaveCount(3);
    await expect(page.getByText('Answer the required questions above.', { exact: true })).toBeVisible();
    await expect(page.locator('#q-fq_req_a')).toBeInViewport();
    expect(seen).toHaveLength(0);
  });

  test('US-057-AC2: whitespace-only text counts as unanswered', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody(true, [q('fq_t', 'Required text', 'short', true)]));
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await page.getByLabel('Required text').fill('   \t ');
    await submitBtn(page).click();
    await expect(page.getByText('This question is required.')).toBeVisible();
    expect(seen).toHaveLength(0);
    await page.getByLabel('Required text').fill(' ok ');
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(seen).toHaveLength(1);
  });

  test('US-057-AC3: a required checkbox question needs at least one tick', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody(true, [q('fq_c', 'Tick something', 'checkboxes', true, ['One', 'Two'])]));
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await submitBtn(page).click();
    await expect(page.getByText('This question is required.')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Two' }).check();
    await page.getByRole('checkbox', { name: 'Two' }).uncheck();
    await submitBtn(page).click();
    await expect(page.getByText('This question is required.')).toBeVisible();
    expect(seen).toHaveLength(0);
    await page.getByRole('checkbox', { name: 'One' }).check();
    await submitBtn(page).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect((seen[0]!.body.answers as Record<string, unknown>).fq_c).toEqual(['One']);
  });

  test('US-057-AC4: a question\'s error disappears as soon as it is answered', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, eventBody(true, longForm));
    await page.goto(`/f/${EVENT_CODE}`);
    await submitBtn(page).click();
    await expect(page.getByText('This question is required.')).toHaveCount(3);
    await page.getByLabel('First required text').fill('x');
    await expect(page.getByText('This question is required.')).toHaveCount(2);
    await expect(page.getByText('Answer the required questions above.', { exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Yes' }).check();
    await expect(page.getByText('This question is required.')).toHaveCount(1);
    await expect(page.getByText('Answer the required question above.', { exact: true })).toBeVisible();
    await page.getByRole('checkbox', { name: 'One' }).check();
    await expect(page.getByText('This question is required.')).toHaveCount(0);
    await expect(page.getByText(/Answer the required/)).toHaveCount(0);
  });
});
