import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '..', '..');
const eslint = new ESLint({ cwd: repo });

async function ruleHits(relPath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(repo, relPath) });
  return (result?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-syntax').map((m) => m.message);
}

const APP_FILES = ['apps/desktop/src/Planted.tsx', 'apps/relay/audience/src/Planted.tsx'];

const BANNED: Record<string, string> = {
  'JSX dangerouslySetInnerHTML': 'export const A = (p: { t: string }) => <div dangerouslySetInnerHTML={{ __html: p.t }} />;',
  'props object with dangerouslySetInnerHTML': 'export const props = { dangerouslySetInnerHTML: { __html: "x" } };',
  'innerHTML assignment': 'export function f(el: HTMLElement, t: string) { el.innerHTML = t; }',
  'innerHTML read': 'export function f(el: HTMLElement) { return el.innerHTML; }',
  'computed innerHTML': 'export function f(el: HTMLElement, t: string) { el["innerHTML"] = t; }',
  'innerHTML compound assignment': 'export function f(el: HTMLElement, t: string) { el.innerHTML += t; }',
};

describe('US-076-AC3: audience text is never markup', () => {
  for (const file of APP_FILES) {
    for (const [label, code] of Object.entries(BANNED)) {
      it(`US-076-AC3: ${label} fails lint in ${file}`, async () => {
        const hits = await ruleHits(file, code);
        expect(hits.length).toBeGreaterThan(0);
        expect(hits.join(' ')).toMatch(/US-076/);
      });
    }

    it(`US-076-AC3: plain text rendering passes lint in ${file}`, async () => {
      const hits = await ruleHits(file, 'export const A = (p: { t: string }) => <p>{p.t}</p>;\nexport function f(el: HTMLElement, t: string) { el.textContent = t; }');
      expect(hits).toEqual([]);
    });
  }

  it('US-076-AC3: the root build runs lint first, so a hit fails the build', () => {
    const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
    expect(pkg.scripts.build).toMatch(/^npm run lint &&/);
    expect(pkg.scripts.lint).toMatch(/eslint \. --max-warnings=0/);
  });
});
