import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

const DIST = join(import.meta.dirname, '../../apps/relay/dist/public');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
}

test('US-085-AC4: the class page\'s HTML, JS and CSS together are at most 150 KB gzipped, fonts excluded', () => {
  const all = files(DIST);
  const counted = all.filter((f) => /\.(html|js|css)$/.test(f));
  const fonts = all.filter((f) => /\.(woff2?|ttf|otf)$/.test(f));
  expect(counted.some((f) => f.endsWith('index.html'))).toBe(true);
  expect(counted.some((f) => f.endsWith('.js'))).toBe(true);
  expect(counted.some((f) => f.endsWith('.css'))).toBe(true);
  expect(fonts.length).toBeGreaterThan(0); // fonts exist, are separate files, and are not counted
  const gz = counted.reduce((sum, f) => sum + gzipSync(readFileSync(f)).length, 0);
  console.log(`US-085-AC4 gzipped HTML+JS+CSS: ${gz} bytes (${(gz / 1024).toFixed(1)} KB of 150 KB); fonts excluded: ${fonts.length} files`);
  expect(gz).toBeLessThanOrEqual(150 * 1024);
  // no font is inlined into the CSS
  for (const css of counted.filter((f) => f.endsWith('.css'))) expect(readFileSync(css, 'utf8')).not.toMatch(/data:font|base64/);
});
