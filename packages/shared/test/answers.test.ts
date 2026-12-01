// US-074-AC1/AC2: answer and text rules shared by phone and relay.
import { describe, expect, it } from 'vitest';
import { checkAnswers, lengthProblem } from '../src/index.ts';
import type { FormQuestionData } from '../src/index.ts';
import { eventQuestions } from '../../../fixtures/index.ts';

const qs: FormQuestionData[] = eventQuestions.map((q) => ({ ...q, options: [...q.options] }));
const [enjoy, heard, parts, change, name] = qs.map((q) => q.id) as [string, string, string, string, string];
const valid = { [enjoy]: 'The food', [heard]: 'Friend or family', [parts]: ['Silent auction', 'Dinner'], [change]: '', [name]: 'Aisha' };

describe('event answers against the form', () => {
  it('US-074-AC2: a valid set is accepted and normalised (every question present, checkboxes in option order, text cleaned)', () => {
    const r = checkAnswers(qs, { ...valid, [enjoy]: '  The food\r\n' });
    expect(r).toEqual({ ok: true, answers: { ...valid, [parts]: ['Dinner', 'Silent auction'] } });
    // Only the required question answered: the rest become empty.
    expect(checkAnswers(qs, { [heard]: 'Other' })).toEqual({ ok: true, answers: { [enjoy]: '', [heard]: 'Other', [parts]: [], [change]: '', [name]: '' } });
  });

  it('US-074-AC2: unknown question id, option not offered, missing required, over-long text and wrong JSON type are refused', () => {
    const problem = (answers: Record<string, unknown>) => {
      const r = checkAnswers(qs, answers);
      return r.ok ? null : r.problem;
    };
    expect(problem({ ...valid, fq_nope: 'x' })).toEqual({ field: 'answers.fq_nope', rule: 'unknown_question' });
    expect(problem({ ...valid, [heard]: 'Television' })).toEqual({ field: `answers.${heard}`, rule: 'not_an_option' });
    expect(problem({ ...valid, [parts]: ['Dinner', 'Karaoke'] })).toEqual({ field: `answers.${parts}`, rule: 'not_an_option' });
    expect(problem({ ...valid, [parts]: ['Dinner', 'Dinner'] })).toEqual({ field: `answers.${parts}`, rule: 'duplicate_option' });
    const withoutRequired: Record<string, unknown> = { ...valid };
    delete withoutRequired[heard];
    expect(problem(withoutRequired)).toEqual({ field: `answers.${heard}`, rule: 'required' });
    expect(problem({ ...valid, [heard]: '' })).toEqual({ field: `answers.${heard}`, rule: 'required' });
    expect(problem({ ...valid, [name]: 'x'.repeat(301) })).toEqual({ field: `answers.${name}`, rule: 'max', limit: 300 });
    expect(problem({ ...valid, [name]: '😀'.repeat(300) })).toBeNull();
    expect(problem({ ...valid, [enjoy]: 'x'.repeat(2001) })).toEqual({ field: `answers.${enjoy}`, rule: 'max', limit: 2000 });
    expect(problem({ ...valid, [enjoy]: 'x'.repeat(2000) })).toBeNull();
    expect(problem({ ...valid, [enjoy]: ['x'] })).toEqual({ field: `answers.${enjoy}`, rule: 'type' });
    expect(problem({ ...valid, [heard]: ['Other'] })).toEqual({ field: `answers.${heard}`, rule: 'type' });
    expect(problem({ ...valid, [parts]: 'Dinner' })).toEqual({ field: `answers.${parts}`, rule: 'type' });
    expect(problem({ ...valid, [parts]: [3] })).toEqual({ field: `answers.${parts}`, rule: 'type' });
    expect(problem({ ...valid, [name]: 7 })).toEqual({ field: `answers.${name}`, rule: 'type' });
  });

  it('US-074-AC2: a required checkbox question needs at least one option', () => {
    const req = qs.map((q) => (q.id === parts ? { ...q, required: true } : q));
    const r = checkAnswers(req, { ...valid, [parts]: [] });
    expect(r).toEqual({ ok: false, problem: { field: `answers.${parts}`, rule: 'required' } });
  });
});

describe('SC-7 length problems', () => {
  it('US-074-AC1: 1-300 code points after cleaning; reports the broken bound', () => {
    expect(lengthProblem('', 1, 300)).toEqual({ rule: 'min', limit: 1 });
    expect(lengthProblem('😀'.repeat(300), 1, 300)).toBeNull();
    expect(lengthProblem('x'.repeat(301), 1, 300)).toEqual({ rule: 'max', limit: 300 });
  });
});
