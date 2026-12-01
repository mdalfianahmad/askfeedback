import { expect, test } from './fixtures.ts';

// Against the local relay (fixture workspace keyed by the PRD fixture key).
const KEY = 'K7QM4TX9WR2D8HNB';
const DISPLAY = 'K7QM-4TX9-WR2D-8HNB';

test('US-002-AC2: the fixture key connects against the local relay and opens Home', async ({ page }) => {
  const verify: string[] = [];
  page.on('request', (r) => r.url().includes('/api/workspace/verify') && verify.push(r.method()));
  await page.goto('/');
  await page.getByLabel('Workspace key').fill('k7qm 4tx9 wr2d 8hnb');
  await expect(page.getByLabel('Workspace key')).toHaveValue(DISPLAY);
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
  expect(verify).toEqual(['GET']);
  const sets = await page.evaluate(() => window.__ipcCalls.filter((c) => c.cmd === 'key_set').map((c) => c.args));
  expect(sets).toEqual([{ key: KEY }]);
});

test('US-004-AC2: after a successful connect, localStorage, sessionStorage and IndexedDB hold no form of the key', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Workspace key').fill(DISPLAY);
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByRole('heading', { name: /Your classes and/ })).toBeVisible();
  const dump = await page.evaluate(async () => {
    const out: string[] = [];
    for (const s of [localStorage, sessionStorage]) {
      for (let i = 0; i < s.length; i++) out.push(`${s.key(i)}=${s.getItem(s.key(i)!)}`);
    }
    const dbs = await indexedDB.databases();
    for (const info of dbs) {
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open(info.name!);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      for (const store of Array.from(db.objectStoreNames)) {
        const all = await new Promise<unknown[]>((res) => {
          const req = db.transaction(store).objectStore(store).getAll();
          req.onsuccess = () => res(req.result);
        });
        out.push(`${info.name}/${store}=${JSON.stringify(all)}`);
      }
      db.close();
    }
    return { text: out.join('\n'), databases: dbs.map((d) => d.name), href: location.href };
  });
  expect(dump.text).not.toContain(KEY);
  expect(dump.text).not.toContain(DISPLAY);
  expect(dump.text.toLowerCase()).not.toContain(KEY.toLowerCase());
  expect(dump.href).not.toContain(KEY);
  console.log(`US-004-AC2 storage scan: localStorage+sessionStorage entries=${dump.text ? dump.text.split('\n').length : 0}, IndexedDB databases=${JSON.stringify(dump.databases)}, key found=false`);
});

test('US-002-AC3: a wrong key gets 401 from the relay: the error shows, the typed value stays, nothing is stored', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Workspace key').fill('2D8H-NBK7-QM4T-X9WR');
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByRole('alert')).toContainText('That key was not found. Check for typos. Keys have 16 letters and numbers.');
  await expect(page.getByLabel('Workspace key')).toHaveValue('2D8H-NBK7-QM4T-X9WR');
  const sets = await page.evaluate(() => window.__ipcCalls.filter((c) => c.cmd === 'key_set'));
  expect(sets).toEqual([]);
});

test('US-011-AC3: Start a new workspace against a relay that already has one shows the message and switches tabs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Start a new workspace' }).click();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('alert')).toContainText("This server already has a workspace. Choose 'I have a key' and enter its key.");
  await expect(page.getByRole('tab', { name: 'I have a key' })).toHaveAttribute('aria-selected', 'true');
});

test.describe('a key rotated elsewhere', () => {
  test.use({ storedKey: '2D8HNBK7QM4TX9WR' });

  test('US-009-AC1: a 401 from the relay (the Home list poll, since S7) deletes the key, closes QR windows and shows Connect with the message', async ({ page }) => {
    await page.goto('/');
    // Home polls on launch now, so the 401 arrives before anyone can open Settings.
    await expect(page.getByRole('heading', { name: 'Connect this computer' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(
      "This computer's key no longer works. It may have been changed on another computer. Enter the current key.",
    );
    const cmds = await page.evaluate(() => window.__ipcCalls.map((c) => c.cmd));
    expect(cmds).toContain('key_delete');
    expect(cmds).toContain('qr_close_all');
  });
});
