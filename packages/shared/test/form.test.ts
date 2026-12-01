// SC-6 Start rules and SC-8 headers, shared by relay and desktop.
import { describe, expect, it } from 'vitest';
import { formStartProblem, sheetHeader } from '../src/index.ts';
import type { FormQuestionData } from '../src/index.ts';
import { eventQuestions } from '../../../fixtures/index.ts';

const q = (over: Partial<FormQuestionData> = {}): FormQuestionData => ({ id: 'fq_x', text: 'Q?', type: 'short', required: false, options: [], ...over });

describe('SC-6 form checks at Start', () => {
  it('US-021-AC3: a valid form has no problem', () => {
    expect(formStartProblem(eventQuestions.map((x) => ({ ...x, options: [...x.options] })))).toBeNull();
    expect(formStartProblem([q({ type: 'checkboxes', options: Array.from({ length: 20 }, (_, i) => `o${i}`) })])).toBeNull();
  });

  it('US-021-AC3: empty question text, choice with no options, empty option, duplicate options give questionIndex and rule', () => {
    expect(formStartProblem([q(), q({ text: '' })])).toEqual({ questionIndex: 1, rule: 'text_empty' });
    expect(formStartProblem([q({ text: ' \n ' })])).toEqual({ questionIndex: 0, rule: 'text_empty' });
    expect(formStartProblem([q(), q(), q({ type: 'multiple_choice', options: [] })])).toEqual({ questionIndex: 2, rule: 'options_missing' });
    expect(formStartProblem([q({ type: 'checkboxes', options: ['A', '  '] })])).toEqual({ questionIndex: 0, rule: 'option_empty' });
    expect(formStartProblem([q({ type: 'multiple_choice', options: ['Dinner', ' dinner '] })])).toEqual({ questionIndex: 0, rule: 'options_duplicate' });
    // the first broken question wins
    expect(formStartProblem([q({ text: '' }), q({ type: 'checkboxes', options: [] })])).toEqual({ questionIndex: 0, rule: 'text_empty' });
  });

  it('US-021-AC3: more than 30 questions cannot start (SC-6 1-30)', () => {
    expect(formStartProblem(Array.from({ length: 30 }, () => q()))).toBeNull();
    expect(formStartProblem(Array.from({ length: 31 }, () => q()))).toEqual({ questionIndex: 30, rule: 'too_many_questions' });
  });
});

describe('SC-8 headers', () => {
  it('US-020-AC2: class header is Date | Time | Class name | Question', () => {
    expect(sheetHeader('class', [])).toEqual(['Date', 'Time', 'Class name', 'Question']);
  });

  it('US-021-AC1: event header is Date | Time | Event name | question texts in order', () => {
    expect(sheetHeader('event', eventQuestions)).toEqual(['Date', 'Time', 'Event name', ...eventQuestions.map((x) => x.text)]);
  });
});

describe('hasDuplicateOptions (SC-6 option rule, one place)', () => {
  it('US-043-AC4: options equal after trimming and ignoring case are duplicates; empty options are not', async () => {
    const shared = (await import('../src/index.ts')) as unknown as { hasDuplicateOptions?: (o: string[]) => boolean };
    const f = shared.hasDuplicateOptions;
    expect([f?.(['A', ' a ']), f?.(['A', 'B']), f?.(['', '  ']), f?.(['x', '', 'X'])]).toEqual([true, false, false, true]);
  });
});
