import { describe, expect, it } from 'vitest';
import { savedAnswers } from '../src/index.ts';

describe('savedAnswers (US-078-AC1/AC2 plural rule)', () => {
  it('US-078-AC1: 0, 1 and many', () => {
    expect(savedAnswers(0)).toBe('0 answers are');
    expect(savedAnswers(1)).toBe('1 answer is');
    expect(savedAnswers(2)).toBe('2 answers are');
    expect(savedAnswers(1200)).toBe('1200 answers are');
  });
});
