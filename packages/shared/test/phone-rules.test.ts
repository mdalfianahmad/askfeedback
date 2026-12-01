import { describe, expect, it } from 'vitest';
import { clipToLimit, missingRequiredIds, requiredNotice, trimmedNotice, type FormQuestionData } from '../src/index.ts';

const q = (id: string, type: FormQuestionData['type'], required: boolean): FormQuestionData => ({ id, text: id, type, required, options: type === 'short' || type === 'paragraph' ? [] : ['A', 'B'] });

describe('phone keystroke limit (SC-7 code points)', () => {
  it('US-052-AC1: counts code points, so an emoji is 1', () => {
    expect(clipToLimit('👍', 300)).toEqual({ text: '👍', length: 1, trimmed: false });
  });

  it('US-052-AC2: 500 characters keep the first 300 and are reported trimmed', () => {
    const out = clipToLimit('x'.repeat(500), 300);
    expect(out.text).toBe('x'.repeat(300));
    expect(out.length).toBe(300);
    expect(out.trimmed).toBe(true);
  });

  it('US-052-AC2: exactly 300 is untouched, 301 loses one', () => {
    expect(clipToLimit('y'.repeat(300), 300).trimmed).toBe(false);
    expect(clipToLimit('y'.repeat(301), 300).text).toBe('y'.repeat(300));
  });

  it('US-052-AC2: never splits a surrogate pair', () => {
    const out = clipToLimit('a' + '👍'.repeat(300), 300);
    expect([...out.text].length).toBe(300);
    expect(out.text.endsWith('👍')).toBe(true);
  });

  it('US-052-AC1: the count is of the cleaned text (CRLF is one, controls are not counted)', () => {
    expect(clipToLimit('a\r\nb\u0007', 300).length).toBe(3);
  });

  it('US-052-AC2: trailing spaces typed at the limit do not count, leading text still capped at 300', () => {
    const out = clipToLimit('z'.repeat(300) + '   ', 300);
    expect(out.trimmed).toBe(false);
    expect(out.length).toBe(300);
  });

  it('US-056-AC3: the paragraph limit is 2000', () => {
    expect(clipToLimit('p'.repeat(2500), 2000).length).toBe(2000);
  });

  it('US-052-AC2: notices', () => {
    expect(trimmedNotice(300)).toBe('Trimmed to 300 characters.');
    expect(trimmedNotice(2000)).toBe('Trimmed to 2000 characters.');
  });
});

describe('phone required answers', () => {
  it('US-057-AC1: the notice is singular for one and plural for more', () => {
    expect(requiredNotice(1)).toBe('Answer the required question above.');
    expect(requiredNotice(2)).toBe('Answer the required questions above.');
  });

  it('US-057-AC2: whitespace-only text counts as unanswered', () => {
    expect(missingRequiredIds([q('a', 'short', true)], { a: '  \n ' })).toEqual(['a']);
  });

  it('US-057-AC3: a required checkbox question needs one tick', () => {
    expect(missingRequiredIds([q('c', 'checkboxes', true)], { c: [] })).toEqual(['c']);
    expect(missingRequiredIds([q('c', 'checkboxes', true)], { c: ['A'] })).toEqual([]);
  });

  it('US-057-AC1: optional questions never count; order follows the form', () => {
    const qs = [q('a', 'short', true), q('b', 'paragraph', false), q('c', 'multiple_choice', true)];
    expect(missingRequiredIds(qs, {})).toEqual(['a', 'c']);
  });
});
