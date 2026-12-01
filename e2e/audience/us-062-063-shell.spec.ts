import { expect, test } from '@playwright/test';
import { CLASS_CODE, CLASS_NAME, EVENT_CODE, bar, classBody, eventBody, mockItem, pauseClock } from './helpers.ts';

const HOST = 'localhost:8787';

test.describe('Area J: shared states', () => {
  test('US-063-AC1: unknown code (real relay 404) shows B17', async ({ page }) => {
    await page.goto('/c/ZZZZZZ');
    await expect(page.getByRole('heading', { name: "This code doesn't work" })).toBeVisible();
    await expect(page.getByText("The link in this QR code isn't valid, or it has been changed. Ask the host to show the code again, then scan it from the host's screen.")).toBeVisible();
    await expect(page.getByText(`Real codes open a page on ${HOST}`)).toBeVisible();
    await bar(page, 'Live Q&A');
  });

  test('US-063-AC1: a deleted code (relay 404) shows B17', async ({ page }) => {
    await mockItem(page, 'KJ6T4M', 404, { error: { code: 'NOT_FOUND', message: 'That class or event was not found.' } });
    await page.goto('/f/KJ6T4M');
    await expect(page.getByRole('heading', { name: "This code doesn't work" })).toBeVisible();
  });

  for (const path of ['/c/abc', '/x/MN4K7Q', '/', '/c/MN4K7', '/c/MN4K7QX', '/c/MN4K7U']) {
    test(`US-063-AC1: ${path} shows B17 and asks the relay nothing`, async ({ page }) => {
      const asked: string[] = [];
      page.on('request', (r) => r.url().includes('/api/') && asked.push(r.url()));
      await page.goto(path);
      await expect(page.getByRole('heading', { name: "This code doesn't work" })).toBeVisible();
      expect(asked).toEqual([]);
    });
  }

  test('US-063-AC2: /c/<event code> replaces the address with /f/<code> and shows the event', async ({ page }) => {
    await page.goto(`/c/${EVENT_CODE}`);
    await expect(page).toHaveURL(new RegExp(`/f/${EVENT_CODE}$`));
    await bar(page, 'Event feedback');
    await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-kind', 'event');
    // replaced, not pushed: back leaves the site instead of returning to the wrong address
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(2);
  });

  test('US-063-AC2: /f/<class code> replaces the address with /c/<code> and shows the class', async ({ page }) => {
    await page.goto(`/f/${CLASS_CODE}`);
    await expect(page).toHaveURL(new RegExp(`/c/${CLASS_CODE}$`));
    await bar(page, 'Class Q&A');
    await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-kind', 'class');
  });

  test('US-063-AC3: a lowercase code works', async ({ page }) => {
    await page.goto(`/c/${CLASS_CODE.toLowerCase()}`);
    await bar(page, 'Class Q&A');
    await expect(page.getByRole('heading', { name: CLASS_NAME })).toBeVisible();
    await expect(page.getByTestId('audience-shell')).toHaveAttribute('data-code', CLASS_CODE);
  });

  test('US-062-AC1: a network failure shows B15 with "no response from <host>"', async ({ page }) => {
    await page.route(`**/api/public/items/${CLASS_CODE}`, (r) => r.abort('failed'));
    await page.goto(`/c/${CLASS_CODE}`);
    await expect(page.getByRole('heading', { name: "Can't reach the server" })).toBeVisible();
    await expect(page.getByText("Check your phone's Wi-Fi or mobile data, then try again. If other pages load fine, the host's session may be down. Tell the host.")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByText(`Error: no response from ${HOST}`)).toBeVisible();
  });

  test('US-062-AC1: a 5xx shows B15 with "server returned <status>"', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 503, { error: { code: 'X', message: 'down' } });
    await page.goto(`/c/${CLASS_CODE}`);
    await expect(page.getByRole('heading', { name: "Can't reach the server" })).toBeVisible();
    await expect(page.getByText('Error: server returned 503')).toBeVisible();
  });

  test('US-062-AC1: a request with no answer for 10 seconds shows B15 (not before)', async ({ page }) => {
    await pauseClock(page);
    await page.route(`**/api/public/items/${CLASS_CODE}`, () => {
      /* never answered */
    });
    await page.goto(`/c/${CLASS_CODE}`);
    await page.clock.runFor(9_900);
    await expect(page.getByRole('heading', { name: "Can't reach the server" })).toHaveCount(0);
    await page.clock.runFor(200);
    await expect(page.getByRole('heading', { name: "Can't reach the server" })).toBeVisible();
    await expect(page.getByText(`Error: no response from ${HOST}`)).toBeVisible();
  });

  test('US-062-AC2: Try again repeats the request and shows the right page on success', async ({ page }) => {
    let n = 0;
    await page.route(`**/api/public/items/${EVENT_CODE}`, (r) => {
      n += 1;
      return n === 1 ? r.abort('failed') : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(eventBody()) });
    });
    await page.goto(`/f/${EVENT_CODE}`);
    await page.getByRole('button', { name: 'Try again' }).click();
    await bar(page, 'Event feedback');
    expect(n).toBe(2);
  });

  test('US-062-AC2: Try again that fails again stays on B15', async ({ page }) => {
    let n = 0;
    await page.route(`**/api/public/items/${CLASS_CODE}`, (r) => {
      n += 1;
      return r.abort('failed');
    });
    await page.goto(`/c/${CLASS_CODE}`);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => n).toBe(2);
    await expect(page.getByRole('heading', { name: "Can't reach the server" })).toBeVisible();
  });

  test('US-062-AC1: a class mock sanity check (open:true body is used as returned)', async ({ page }) => {
    await mockItem(page, CLASS_CODE, 200, classBody(true));
    await page.goto(`/c/${CLASS_CODE}`);
    await expect(page.getByRole('heading', { name: CLASS_NAME })).toBeVisible();
  });
});
