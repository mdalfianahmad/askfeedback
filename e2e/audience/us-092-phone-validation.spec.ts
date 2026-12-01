import { expect, test } from '@playwright/test';
import { CLASS_CODE, EVENT_CODE, classBody, eventBody, mockItem, onSubmit, created } from './helpers.ts';

// US-092-AC6 (phone half): every phone form that POSTs a body parses it with the shared zod schema first.
test.describe('US-092-AC6 phone bodies are validated before they are sent', () => {
  test('US-092-AC6: a class body the shared schema refuses (no sittingId) is never posted; the text stays', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, { ...classBody(), sittingId: null });
    const seen = await onSubmit(page, CLASS_CODE, created);
    await page.goto(`/c/${CLASS_CODE}`);
    await page.getByLabel('Your question').fill('Will this be posted?');
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByText("This can't be sent. Check what you typed and try again.")).toBeVisible();
    await expect(page.getByLabel('Your question')).toHaveValue('Will this be posted?');
    expect(seen).toHaveLength(0);
  });

  test('US-092-AC6: an event body the shared schema refuses is never posted; the answers stay', async ({ page }) => {
    await mockItem(page, EVENT_CODE, 200, { ...eventBody(), sittingId: null });
    const seen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/f/${EVENT_CODE}`);
    await page.getByRole('radio', { name: 'Social media' }).check();
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText("This can't be sent. Check what you typed and try again.")).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Social media' })).toBeChecked();
    expect(seen).toHaveLength(0);
  });

  test('US-092-AC6: a valid class body and a valid event body are posted exactly as the schemas parse them', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody());
    await mockItem(page, EVENT_CODE, 200, eventBody());
    const classSeen = await onSubmit(page, CLASS_CODE, created);
    const eventSeen = await onSubmit(page, EVENT_CODE, created);
    await page.goto(`/c/${CLASS_CODE}`);
    await page.getByLabel('Your question').fill('  A question  ');
    await page.getByRole('button', { name: 'Send question' }).click();
    await expect(page.getByRole('heading', { name: 'Question sent' })).toBeVisible();
    await page.goto(`/f/${EVENT_CODE}`);
    await page.getByRole('radio', { name: 'Other' }).check();
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    expect(classSeen[0]!.body.text).toBe('A question');
    expect(Object.keys(eventSeen[0]!.body).sort()).toEqual(['answers', 'sittingId', 'submissionId']);
  });
});
