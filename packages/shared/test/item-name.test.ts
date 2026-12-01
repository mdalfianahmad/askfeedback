// US-014-AC1: item names are cleaned per SC-7, newlines become spaces, and must be 1-80 code points.
// One rule in packages/shared, used by the relay (body schemas) and the desktop name field.
import { describe, expect, it } from 'vitest';
import { itemCreateBody, itemPatchBody } from '../src/index.ts';

const createName = (name: unknown) => itemCreateBody.safeParse({ kind: 'class', name });
const patchName = (name: unknown) => itemPatchBody.safeParse({ name });

describe('US-014 item name rule', () => {
  it('US-014-AC1: 80 code points is accepted, 81 is refused, counting code points not UTF-16 units', () => {
    for (const parse of [createName, patchName]) {
      expect(parse('a'.repeat(80)).success).toBe(true);
      expect(parse('😀'.repeat(80)).success).toBe(true);
      expect(parse('a'.repeat(81)).success).toBe(false);
      expect(parse('😀'.repeat(81)).success).toBe(false);
    }
  });

  it('US-014-AC1: the limit applies after cleaning, so padding does not count', () => {
    expect(createName(`   ${'a'.repeat(80)}\n\n `).success).toBe(true);
  });

  it('US-014-AC1: newlines become spaces after SC-7 cleaning', () => {
    const res = createName('  Tafsir\r\nclass\u0007 \n\n\n\nnight  ');
    expect(res.success).toBe(true);
    // \r\n -> \n, BEL removed, four newlines collapse to two, each newline becomes a space.
    expect(res.data!.name).toBe('Tafsir class   night');
    const patched = patchName('Contracts 101,\nTuesday night');
    expect(patched.success && 'name' in patched.data ? patched.data.name : null).toBe('Contracts 101, Tuesday night');
  });

  it('US-014-AC1: empty, whitespace-only and control-only names are refused on the name field', () => {
    for (const bad of ['', '   ', '\n\n\n', '\u0007\u0008', '\r\n']) {
      const res = createName(bad);
      expect(res.success, JSON.stringify(bad)).toBe(false);
      expect(res.error!.issues[0]!.path).toEqual(['name']);
      expect(patchName(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});
