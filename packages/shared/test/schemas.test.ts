import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classSubmissionBody,
  eventSubmissionBody,
  formPutBody,
  itemCreateBody,
  itemPatchBody,
  requestBodySchemas,
  submissionBody,
  workspaceCreateBody,
  workspaceRotateBody,
} from '../src/index.ts';
import { KEY_NORMALISED, eventQuestions } from '../../../fixtures/index.ts';

const repo = join(import.meta.dirname, '..', '..', '..');
const SID = '0123456789abcdef0123456789abcdef';
const ok = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => expect(s.safeParse(v).success).toBe(true);
const bad = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => expect(s.safeParse(v).success).toBe(false);

describe('SC-9 request body schemas', () => {
  it('US-092-AC6: exactly one schema is exported per SC-9 route that takes a body', () => {
    expect(Object.keys(requestBodySchemas).sort()).toEqual(
      [
        'PATCH /api/items/:id',
        'POST /api/items',
        'POST /api/public/items/:code/submissions',
        'POST /api/workspace',
        'POST /api/workspace/rotate',
        'PUT /api/items/:id/form',
      ].sort(),
    );
    expect(requestBodySchemas['POST /api/workspace']).toBe(workspaceCreateBody);
    expect(requestBodySchemas['POST /api/workspace/rotate']).toBe(workspaceRotateBody);
    expect(requestBodySchemas['POST /api/items']).toBe(itemCreateBody);
    expect(requestBodySchemas['PATCH /api/items/:id']).toBe(itemPatchBody);
    expect(requestBodySchemas['PUT /api/items/:id/form']).toBe(formPutBody);
    expect(requestBodySchemas['POST /api/public/items/:code/submissions']).toBe(submissionBody);
  });

  it('US-092-AC6: workspace bodies take a normalised 16-character key only', () => {
    ok(workspaceCreateBody, { key: KEY_NORMALISED });
    bad(workspaceCreateBody, { key: 'K7QM-4TX9-WR2D-8HNB' });
    bad(workspaceCreateBody, { key: 'K7QM4TX9WR2D8HNU' });
    bad(workspaceCreateBody, { key: 'K7QM4TX9WR2D8HN' });
    bad(workspaceCreateBody, {});
    ok(workspaceRotateBody, { newKey: KEY_NORMALISED });
    bad(workspaceRotateBody, { key: KEY_NORMALISED });
  });

  it('US-092-AC6: item create needs kind class|event and a non-blank name', () => {
    ok(itemCreateBody, { kind: 'class', name: 'Contracts 101, Tuesday evening' });
    ok(itemCreateBody, { kind: 'event', name: 'Annual Community Dinner' });
    bad(itemCreateBody, { kind: 'quiz', name: 'x' });
    bad(itemCreateBody, { kind: 'class', name: '   ' });
    bad(itemCreateBody, { kind: 'class' });
  });

  it('US-092-AC6: item patch takes exactly one of name or archived', () => {
    ok(itemPatchBody, { name: 'New name' });
    ok(itemPatchBody, { archived: true });
    bad(itemPatchBody, {});
    bad(itemPatchBody, { name: 'x', archived: true });
    bad(itemPatchBody, { archived: 'yes' });
  });

  it('US-092-AC6: form body follows SC-6 limits', () => {
    const q = (over: object = {}) => ({ text: 'Q', type: 'short', required: false, options: [], ...over });
    const form = (over: object = {}) => ({ title: 'Annual Community Dinner', description: '', questions: [q()], version: 1, ...over });
    ok(formPutBody, form({ questions: eventQuestions.map((x) => ({ ...x })) }));
    ok(formPutBody, form({ questions: [] }));
    ok(formPutBody, form({ title: 'x'.repeat(120), description: 'd'.repeat(500) }));
    bad(formPutBody, form({ title: '' }));
    bad(formPutBody, form({ title: 'x'.repeat(121) }));
    bad(formPutBody, form({ description: 'd'.repeat(501) }));
    ok(formPutBody, form({ questions: Array.from({ length: 30 }, () => q()) }));
    bad(formPutBody, form({ questions: Array.from({ length: 31 }, () => q()) }));
    ok(formPutBody, form({ questions: [q({ text: '😀'.repeat(300) })] }));
    bad(formPutBody, form({ questions: [q({ text: 'x'.repeat(301) })] }));
    // US-043-AC6: drafts are accepted; Start applies the strict rules (formStartProblem)
    ok(formPutBody, form({ questions: [q({ text: '  ' })] }));
    bad(formPutBody, form({ questions: [q({ type: 'dropdown' })] }));
    // choice questions: at most 20 options, each at most 100 (emptiness and uniqueness are Start rules)
    ok(formPutBody, form({ questions: [q({ type: 'multiple_choice', options: ['A'] })] }));
    ok(formPutBody, form({ questions: [q({ type: 'multiple_choice', options: [] })] }));
    ok(formPutBody, form({ questions: [q({ type: 'checkboxes', options: Array.from({ length: 20 }, (_, i) => `o${i}`) })] }));
    bad(formPutBody, form({ questions: [q({ type: 'checkboxes', options: Array.from({ length: 21 }, (_, i) => `o${i}`) })] }));
    bad(formPutBody, form({ questions: [q({ type: 'checkboxes', options: ['x'.repeat(101)] })] }));
    ok(formPutBody, form({ questions: [q({ type: 'checkboxes', options: [' '] })] }));
    ok(formPutBody, form({ questions: [q({ type: 'multiple_choice', options: ['Dinner', ' dinner '] })] }));
    // text questions carry no options
    bad(formPutBody, form({ questions: [q({ type: 'short', options: ['A'] })] }));
    bad(formPutBody, form({ version: -1 }));
    bad(formPutBody, form({ version: 1.5 }));
  });

  it('US-043-AC6: form PUT accepts drafts but refuses >30 questions, >20 options, text >300, option >100 code points', () => {
    const q = (over: Record<string, unknown> = {}) => ({ text: 'Q?', type: 'short', required: false, options: [], ...over });
    const form = (questions: unknown[]) => ({ title: 'T', description: '', questions, version: 1 });
    ok(formPutBody, form([q({ text: '' }), q({ type: 'checkboxes', options: [] }), q({ type: 'multiple_choice', options: ['', 'A', 'a'] })]));
    ok(formPutBody, form([q({ text: 'x'.repeat(300) }), q({ type: 'checkboxes', options: ['o'.repeat(100)] })]));
    bad(formPutBody, form(Array.from({ length: 31 }, () => q())));
    bad(formPutBody, form([q({ type: 'checkboxes', options: Array.from({ length: 21 }, (_, i) => `o${i}`) })]));
    bad(formPutBody, form([q({ text: 'x'.repeat(301) })]));
    bad(formPutBody, form([q({ type: 'multiple_choice', options: ['o'.repeat(101)] })]));
  });

  it('US-092-AC6: class submission: 32 lowercase hex id, sitting id, text 1-300 code points after SC-7', () => {
    ok(classSubmissionBody, { submissionId: SID, sittingId: 'st_x', text: 'Why?' });
    ok(classSubmissionBody, { submissionId: SID, sittingId: 'st_x', text: '😀'.repeat(300) });
    bad(classSubmissionBody, { submissionId: SID, sittingId: 'st_x', text: 'x'.repeat(301) });
    bad(classSubmissionBody, { submissionId: SID, sittingId: 'st_x', text: ' \r\n\u0007 ' });
    bad(classSubmissionBody, { submissionId: SID.toUpperCase(), sittingId: 'st_x', text: 'Why?' });
    bad(classSubmissionBody, { submissionId: SID.slice(1), sittingId: 'st_x', text: 'Why?' });
    bad(classSubmissionBody, { submissionId: SID, text: 'Why?' });
    const parsed = classSubmissionBody.parse({ submissionId: SID, sittingId: 'st_x', text: '  a\r\n\n\n\nb ' });
    expect(parsed.text).toBe('a\n\nb');
  });

  it('US-092-AC6: event submission: answers are strings (max 2000) or option lists', () => {
    ok(eventSubmissionBody, { submissionId: SID, sittingId: 'st_x', answers: { fq_a: 'Great', fq_b: ['Dinner', 'Performance'], fq_c: '' } });
    bad(eventSubmissionBody, { submissionId: SID, sittingId: 'st_x', answers: { fq_a: 'x'.repeat(2001) } });
    bad(eventSubmissionBody, { submissionId: SID, sittingId: 'st_x', answers: { fq_a: 3 } });
    bad(eventSubmissionBody, { submissionId: SID, sittingId: 'st_x' });
    ok(submissionBody, { submissionId: SID, sittingId: 'st_x', text: 'Why?' });
    ok(submissionBody, { submissionId: SID, sittingId: 'st_x', answers: {} });
    bad(submissionBody, { submissionId: SID, sittingId: 'st_x' });
  });

  it('US-092-AC6: relay, phone and desktop take schemas from shared only (none imports zod itself)', () => {
    const apps = { relay: 'apps/relay', phone: 'apps/relay/audience', desktop: 'apps/desktop' };
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        if (['node_modules', 'dist', 'target', 'gen', '.wrangler'].includes(name)) return [];
        return statSync(p).isDirectory() ? walk(p) : /\.(m?[jt]sx?)$/.test(name) ? [p] : [];
      });
    for (const [label, dir] of Object.entries(apps)) {
      const pkg = JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'));
      expect(pkg.dependencies?.['@askfeedback/shared'], `${label} depends on shared`).toBeDefined();
      expect(pkg.dependencies?.zod, `${label} must not depend on zod directly`).toBeUndefined();
      for (const file of walk(join(repo, dir, 'src'))) {
        expect(readFileSync(file, 'utf8'), file).not.toMatch(/from\s+['"]zod['"]/);
      }
    }
  });
});

describe('strict CSP (no eval) in the webviews', () => {
  it('US-092-AC6: importing the shared schemas turns zod jitless, so parsing never probes new Function', async () => {
    const { z } = await import('zod');
    await import('../src/index.ts');
    expect(z.config().jitless).toBe(true);
  });
});
