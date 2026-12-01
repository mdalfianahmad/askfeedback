import { describe, expect, it } from 'vitest';
import { cleanText, textLength } from '../src/index.ts';

describe('SC-7 text rules', () => {
  it('US-092-AC4: \\r\\n and lone \\r become \\n', () => {
    expect(cleanText('a\r\nb\rc')).toBe('a\nb\nc');
  });

  it('US-092-AC4: control characters other than \\n are removed (C0, DEL, C1, tab)', () => {
    expect(cleanText('a\u0007b\u0000c\u001Fd\u007Fe\u0085f\tg')).toBe('abcdefg');
    expect(cleanText('keep\nnewline')).toBe('keep\nnewline');
  });

  it('US-092-AC4: leading and trailing whitespace is trimmed', () => {
    expect(cleanText('  \n\t hello world \n ')).toBe('hello world');
    expect(cleanText(' \u0007 ')).toBe('');
  });

  it('US-092-AC4: three or more newlines become two; two stay', () => {
    expect(cleanText('a\n\n\n\nb')).toBe('a\n\nb');
    expect(cleanText('a\n\n\nb')).toBe('a\n\nb');
    expect(cleanText('a\n\nb')).toBe('a\n\nb');
    expect(cleanText('a\r\n\r\n\r\nb')).toBe('a\n\nb');
    // a control character between newlines is removed first, then the run collapses
    expect(cleanText('a\n\u0007\n\nb')).toBe('a\n\nb');
  });

  it('US-092-AC4: length counts Unicode code points, so an emoji is 1 and a ZWJ family is 5', () => {
    expect(textLength('😀')).toBe(1);
    expect('😀'.length).toBe(2);
    expect(textLength('👨‍👩‍👧')).toBe(5);
    expect(textLength(cleanText('  héllo 😀 \r\n'))).toBe(7);
  });
});
