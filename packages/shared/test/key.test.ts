import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CODE_ALPHABET,
  formatKey,
  generateItemCode,
  generateKey,
  isValidItemCode,
  normaliseKey,
} from '../src/index.ts';
import { KEY_DISPLAY, KEY_NORMALISED } from '../../../fixtures/index.ts';

afterEach(() => vi.restoreAllMocks());

describe('SC-2 key rules', () => {
  it('US-092-AC3: normalises case, spaces and dashes', () => {
    expect(normaliseKey('k7qm 4tx9-wr2d 8hnb')).toBe('K7QM4TX9WR2D8HNB');
    expect(normaliseKey(KEY_DISPLAY)).toBe(KEY_NORMALISED);
    expect(normaliseKey('  K7QM--4TX9 WR2D-8HNB  ')).toBe(KEY_NORMALISED);
  });

  it('US-092-AC3: O maps to 0, I and L map to 1 (either case)', () => {
    expect(normaliseKey('OOOO-IIII-LLLL-oil0')).toBe('0000111111110110');
  });

  it('US-092-AC3: a key containing U (or any non-alphabet character) is invalid', () => {
    expect(normaliseKey('K7QM-4TX9-WR2D-8HNU')).toBeNull();
    expect(normaliseKey('u7QM4TX9WR2D8HNB')).toBeNull();
    expect(normaliseKey('K7QM-4TX9-WR2D-8HN!')).toBeNull();
    expect(normaliseKey('K7QM_4TX9_WR2D_8HNB')).toBeNull();
  });

  it('US-092-AC3: wrong length is invalid (15, 17, empty)', () => {
    expect(normaliseKey('K7QM4TX9WR2D8HN')).toBeNull();
    expect(normaliseKey('K7QM4TX9WR2D8HNBB')).toBeNull();
    expect(normaliseKey('')).toBeNull();
    expect(normaliseKey(' - ')).toBeNull();
  });

  it('US-092-AC3: formatKey groups by four joined by dashes', () => {
    expect(formatKey(KEY_NORMALISED)).toBe(KEY_DISPLAY);
    expect(formatKey('k7qm 4tx9-wr2d 8hnb')).toBe(KEY_DISPLAY);
  });
});

describe('SC-1/SC-2 generators', () => {
  const only = new RegExp(`^[${CODE_ALPHABET}]+$`);

  it('US-092-AC7: the alphabet is the 32 SC-1 characters, without I, L, O, U', () => {
    expect(CODE_ALPHABET).toBe('0123456789ABCDEFGHJKMNPQRSTVWXYZ');
    expect(new Set(CODE_ALPHABET).size).toBe(32);
  });

  it('US-092-AC7: item codes are 6 alphabet characters, keys are 16', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateItemCode();
      expect(code).toHaveLength(6);
      expect(code).toMatch(only);
      expect(isValidItemCode(code)).toBe(true);
      const key = generateKey();
      expect(key).toHaveLength(16);
      expect(key).toMatch(only);
      expect(normaliseKey(key)).toBe(key);
    }
  });

  it('US-092-AC7: randomness comes from crypto.getRandomValues', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    generateItemCode();
    generateKey();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('US-092-AC7: output follows the random bytes (no Math.random), every symbol reachable', () => {
    const mathSpy = vi.spyOn(Math, 'random');
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(arr: T): T => {
      const bytes = arr as unknown as Uint8Array;
      for (let i = 0; i < bytes.length; i++) bytes[i] = i * 32 + 31; // high bits vary, low 5 bits = 31
      return arr;
    });
    expect(generateItemCode()).toBe('ZZZZZZ');
    expect(mathSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) for (const ch of generateKey()) seen.add(ch);
    expect(seen.size).toBe(32);
  });

  it('US-092-AC7: isValidItemCode rejects wrong length, lowercase and banned letters', () => {
    expect(isValidItemCode('MN4K7Q')).toBe(true);
    expect(isValidItemCode('MN4K7')).toBe(false);
    expect(isValidItemCode('MN4K7QQ')).toBe(false);
    expect(isValidItemCode('mn4k7q')).toBe(false);
    expect(isValidItemCode('MN4K7U')).toBe(false);
    expect(isValidItemCode('MN4K7O')).toBe(false);
  });
});
