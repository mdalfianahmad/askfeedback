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
