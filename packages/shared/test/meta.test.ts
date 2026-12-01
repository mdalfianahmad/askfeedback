import { describe, expect, it } from 'vitest';
import { countLabel, itemMeta, itemStatusText } from '../src/index.ts';
import { homeItems } from '../../../fixtures/index.ts';

const base = { lastRunAt: Date.parse('2026-12-01T11:30:00Z') };

describe('SC-5 item meta', () => {
  it.each(homeItems.map((i) => [i.name, i] as const))('US-092-AC5: B1 meta for %s', (_name, item) => {
    expect(itemMeta(item)).toBe(item.boardMeta);
    expect(itemStatusText(item.status)).toBe(item.boardStatus);
  });

  it('US-092-AC5: event with questions but no sittings says No responses yet', () => {
    expect(itemMeta({ kind: 'event', sittingsCount: 0, submissionsCount: 0, questionCount: 3, lastRunAt: null })).toBe(
      '3 feedback questions. No responses yet.',
    );
    expect(itemMeta({ kind: 'event', sittingsCount: 0, submissionsCount: 0, questionCount: 1, lastRunAt: null })).toBe(
      '1 feedback question. No responses yet.',
    );
  });

  it('US-092-AC5: singular forms for class', () => {
    expect(itemMeta({ kind: 'class', sittingsCount: 1, submissionsCount: 1, questionCount: 0, ...base })).toBe(
      '1 sitting held. 1 question logged. Last run 1 Dec 2026.',
    );
    expect(itemMeta({ kind: 'class', sittingsCount: 1, submissionsCount: 0, questionCount: 0, ...base })).toBe(
      '1 sitting held. 0 questions logged. Last run 1 Dec 2026.',
    );
  });

  it('US-092-AC5: singular forms for event', () => {
    expect(itemMeta({ kind: 'event', sittingsCount: 1, submissionsCount: 1, questionCount: 1, ...base })).toBe(
      '1 feedback question. 1 response logged. Last run 1 Dec 2026.',
    );
    expect(itemMeta({ kind: 'event', sittingsCount: 2, submissionsCount: 0, questionCount: 2, ...base })).toBe(
      '2 feedback questions. 0 responses logged. Last run 1 Dec 2026.',
    );
  });
});

describe('count labels', () => {
  it('US-092-AC8: class label is plural except for 1', () => {
    expect(countLabel('class', 0)).toBe('questions this sitting');
    expect(countLabel('class', 1)).toBe('question this sitting');
    expect(countLabel('class', 2)).toBe('questions this sitting');
    expect(countLabel('class', 84)).toBe('questions this sitting');
  });

  it('US-092-AC8: event label is plural except for 1', () => {
    expect(countLabel('event', 0)).toBe('respondents so far');
    expect(countLabel('event', 1)).toBe('respondent so far');
    expect(countLabel('event', 2)).toBe('respondents so far');
    expect(countLabel('event', 38)).toBe('respondents so far');
  });
});

describe('optionCountLabel', () => {
  it('US-041-AC2: "k options", and "1 option" for one', async () => {
    const shared = (await import('../src/index.ts')) as unknown as { optionCountLabel?: (n: number) => string };
    expect([0, 1, 2, 20].map((n) => shared.optionCountLabel?.(n))).toEqual(['0 options', '1 option', '2 options', '20 options']);
  });
});
