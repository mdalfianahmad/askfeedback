import { describe, expect, it } from 'vitest';
import { keyFieldInput, maskKey, redactKeys } from '../src/index.ts';

// The Connect key field (US-003) and the Settings mask (US-007) are key rules, so they live here.
describe('keyFieldInput: the key field while typing', () => {
  it('US-003-AC1: typing k7qm4 shows K7QM-4', () => {
    expect(keyFieldInput('k7qm4')).toEqual({ display: 'K7QM-4', normalised: 'K7QM4', rejected: false, complete: false });
  });

  it('US-003-AC1: a full group has no trailing dash; the dash appears with the next character', () => {
    expect(keyFieldInput('K7QM').display).toBe('K7QM');
    expect(keyFieldInput('K7QM-').display).toBe('K7QM');
    expect(keyFieldInput('K7QM-4T').display).toBe('K7QM-4T');
  });

  it('US-003-AC1: deleting back over a dash keeps the characters', () => {
    expect(keyFieldInput('K7QM-4TX9-W').display).toBe('K7QM-4TX9-W');
    expect(keyFieldInput('K7QM-4TX9').display).toBe('K7QM-4TX9');
  });

  it('US-003-AC2: 15 characters are not complete; the 16th completes the key', () => {
    expect(keyFieldInput('K7QM4TX9WR2D8HN').complete).toBe(false);
    expect(keyFieldInput('K7QM4TX9WR2D8HNB').complete).toBe(true);
    expect(keyFieldInput('').complete).toBe(false);
  });

  it('US-003-AC3: pasting k7qm 4tx9 wr2d 8hnb shows K7QM-4TX9-WR2D-8HNB, complete', () => {
    expect(keyFieldInput('k7qm 4tx9 wr2d 8hnb')).toEqual({
      display: 'K7QM-4TX9-WR2D-8HNB',
      normalised: 'K7QM4TX9WR2D8HNB',
      rejected: false,
      complete: true,
    });
  });

  it('US-003-AC4: U and ! are dropped and flagged; the rest is kept', () => {
    expect(keyFieldInput('K7QMU')).toMatchObject({ display: 'K7QM', rejected: true });
    expect(keyFieldInput('K7QM!')).toMatchObject({ display: 'K7QM', rejected: true });
    expect(keyFieldInput('u')).toMatchObject({ display: '', rejected: true });
    expect(keyFieldInput('K7Q!M')).toMatchObject({ display: 'K7QM', rejected: true });
  });

  it('US-003-AC5: a 17th valid character is not added', () => {
    expect(keyFieldInput('K7QM-4TX9-WR2D-8HNBX')).toMatchObject({ display: 'K7QM-4TX9-WR2D-8HNB', normalised: 'K7QM4TX9WR2D8HNB' });
    expect(keyFieldInput('K7QM4TX9WR2D8HNB77777').normalised).toHaveLength(16);
  });

  it('US-003-AC6: O shows 0; I and L show 1 (either case)', () => {
    expect(keyFieldInput('O').display).toBe('0');
    expect(keyFieldInput('I').display).toBe('1');
    expect(keyFieldInput('L').display).toBe('1');
    expect(keyFieldInput('oil').display).toBe('011');
  });
});

describe('maskKey', () => {
  it('US-007-AC2: masks all but the last group', () => {
    expect(maskKey('K7QM4TX9WR2D8HNB')).toBe('••••-••••-••••-8HNB');
    expect(maskKey('K7QM-4TX9-WR2D-8HNB')).toBe('••••-••••-••••-8HNB');
  });

  it('US-007-AC2: an invalid key throws instead of masking garbage', () => {
    expect(() => maskKey('K7QM')).toThrow(RangeError);
  });
});

describe('redactKeys', () => {
  it('US-004-AC4: technical lines never show a key, in any form', () => {
    for (const k of ['K7QM-4TX9-WR2D-8HNB', 'K7QM4TX9WR2D8HNB', 'k7qm4tx9wr2d8hnb', 'K7QM 4TX9 WR2D 8HNB']) {
      expect(redactKeys(`no entry for ${k}: denied`)).toBe('no entry for [key]: denied');
    }
  });

  it('US-004-AC4: a key next to 4-letter words is redacted with them, never partly', () => {
    expect(redactKeys('bad item K7QM 4TX9 WR2D 8HNB here')).toBe('bad [key]');
  });

  it('US-004-AC4: a key glued to adjacent letters is still redacted', () => {
    expect(redactKeys('UK7QM4TX9WR2D8HNB')).toBe('U[key]');
    expect(redactKeys('keyK7QM-4TX9-WR2D-8HNB')).toBe('[key]');
    expect(redactKeys('keyK7QM 4TX9 WR2D 8HNB')).toBe('[key]');
    expect(redactKeys('xK7QM4TX9WR2D8HNBx done')).toBe('[key] done');
    expect(redactKeys('error=K7QM4TX9WR2D8HNB;')).toBe('error=[key];');
  });

  it('US-004-AC4: ordinary text, codes and 15-character runs are kept', () => {
    const line = 'User interaction is not allowed. code MN4K7Q K7QM4TX9WR2D8HN';
    expect(redactKeys(line)).toBe(line);
  });
});
