import { itemMeta } from '../../packages/shared/src/index.ts';
import { homeItems } from '../../fixtures/index.ts';
import { expect, test } from './fixtures.ts';

// Real local relay, seeded with the board B1 items. Home is read through the production build.
test.use({ storedKey: 'K7QM4TX9WR2D8HNB' });

test('US-012-AC4: the seeded cards show the board meta lines (the event whose relay count differs from the board uses the relay count)', async ({ page }) => {
  await page.goto('/');
  for (const i of homeItems) {
    const card = page.getByTestId('item-card').filter({ hasText: i.name }).first();
    await expect(card).toBeVisible();
    // Meta is computed from the relay's counts. RT8W3H is seeded with 5 questions where the board prints 6.
    const meta = i.code === 'RT8W3H' ? itemMeta({ ...i, questionCount: 5 }) : i.boardMeta;
    await expect(card.getByText(meta, { exact: true })).toBeVisible();
  }
});

test('US-012-AC7: a created 80-character name is clamped to two lines with the full name in the title', async ({ page, browserName }) => {
  const name = `${browserName} ${'long name '.repeat(8)}`.trim().slice(0, 80).trim();
  await page.goto('/');
  await page.getByRole('button', { name: 'New' }).click();
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByRole('link', { name: 'All classes and events' }).click();
  const card = page.getByTestId('item-card').filter({ has: page.getByText(name, { exact: true }) });
  await expect(card).toHaveAttribute('title', name);
  const clamp = await card.locator('.item-name').evaluate((el) => {
    const s = getComputedStyle(el);
    return { lines: s.getPropertyValue('-webkit-line-clamp'), overflow: s.overflow, ellipsis: s.textOverflow };
  });
  expect(clamp).toEqual({ lines: '2', overflow: 'hidden', ellipsis: 'ellipsis' });
});

test('US-077-AC1: with the relay unreachable Home keeps its list and shows the brick banner', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Open House 2026').first()).toBeVisible();
  await page.route('**/api/**', (r) => r.abort());
  await expect(page.getByText(/^Can't reach the server\. Retrying…/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Open House 2026').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'New' })).toBeDisabled();
});
