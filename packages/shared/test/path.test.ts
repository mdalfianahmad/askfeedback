import { describe, expect, it } from 'vitest';
import { parseItemPath } from '../src/index.ts';

// SC-1 paths; the phone's full B17 behaviour is US-063 (later session).
describe('SC-1 item paths', () => {
  it('reads /c/<code> and /f/<code>, uppercasing the code', () => {
    expect(parseItemPath('/c/MN4K7Q')).toEqual({ kind: 'class', code: 'MN4K7Q' });
    expect(parseItemPath('/f/rt8w3h')).toEqual({ kind: 'event', code: 'RT8W3H' });
    expect(parseItemPath('/c/MN4K7Q/')).toEqual({ kind: 'class', code: 'MN4K7Q' });
  });

  it('returns null for malformed codes, unknown prefixes and the root', () => {
    expect(parseItemPath('/c/abc')).toBeNull();
    expect(parseItemPath('/x/MN4K7Q')).toBeNull();
    expect(parseItemPath('/')).toBeNull();
    expect(parseItemPath('/c/MN4K7U')).toBeNull();
    expect(parseItemPath('/c/MN4K7Q/extra')).toBeNull();
  });
});

describe('itemUrl', () => {
  it('US-034-AC3: the QR address is <publicBaseUrl>/c/<code> or /f/<code>; a different base keeps the path', async () => {
    const { itemUrl } = await import('../src/index.ts');
    expect(itemUrl('http://localhost:8787', 'class', 'MN4K7Q')).toBe('http://localhost:8787/c/MN4K7Q');
    expect(itemUrl('https://ask.example.org', 'event', 'RT8W3H')).toBe('https://ask.example.org/f/RT8W3H');
    expect(itemUrl('https://ask.example.org/', 'class', 'MN4K7Q')).toBe('https://ask.example.org/c/MN4K7Q');
    expect(itemUrl('https://ask.example.org///', 'class', 'MN4K7Q')).toBe('https://ask.example.org/c/MN4K7Q');
  });
});
