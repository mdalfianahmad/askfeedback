// Event answers checked against the sitting's question snapshot (US-074-AC2). The body schema
// cannot know the form, so the relay (and the phone) run this after parsing.
import type { FormQuestionData } from './form.ts';
import { cleanText, lengthProblem } from './text.ts';

export type AnswerValue = string | string[];
export type AnswerRule = 'unknown_question' | 'not_an_option' | 'duplicate_option' | 'required' | 'max' | 'type';

export interface AnswerProblem {
  field: string;
  rule: AnswerRule;
  limit?: number;
}

export type AnswerCheck = { ok: true; answers: Record<string, AnswerValue> } | { ok: false; problem: AnswerProblem };

/** SC-6 answer limits. */
export const SHORT_ANSWER_MAX = 300;
export const PARAGRAPH_ANSWER_MAX = 2000;

/**
 * Every answer key must be a question of the form; values must have the question's JSON type
 * (string for text and multiple choice, string array for checkboxes), choices must be offered
 * options (each at most once), text within its limit, required questions answered. The result
 * lists every question in form order: unanswered text is '', unanswered checkboxes [],
 * checkbox values in option order.
 */
export function checkAnswers(questions: readonly FormQuestionData[], answers: Readonly<Record<string, unknown>>): AnswerCheck {
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const key of Object.keys(answers)) {
    if (!byId.has(key)) return { ok: false, problem: { field: `answers.${key}`, rule: 'unknown_question' } };
  }
  const out: Record<string, AnswerValue> = {};
  for (const q of questions) {
    const field = `answers.${q.id}`;
    const fail = (rule: AnswerRule, limit?: number): AnswerCheck => ({ ok: false, problem: limit === undefined ? { field, rule } : { field, rule, limit } });
    const raw = Object.prototype.hasOwnProperty.call(answers, q.id) ? answers[q.id] : undefined;

    if (q.type === 'checkboxes') {
      if (raw !== undefined && (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string'))) return fail('type');
      const picked = ((raw as string[] | undefined) ?? []).map(cleanText);
      if (new Set(picked).size !== picked.length) return fail('duplicate_option');
      if (picked.some((v) => !q.options.includes(v))) return fail('not_an_option');
      if (q.required && picked.length === 0) return fail('required');
      out[q.id] = q.options.filter((o) => picked.includes(o));
      continue;
    }

    if (raw !== undefined && typeof raw !== 'string') return fail('type');
    const value = cleanText((raw as string | undefined) ?? '');
    if (q.required && value === '') return fail('required');
    if (q.type === 'multiple_choice') {
      if (value !== '' && !q.options.includes(value)) return fail('not_an_option');
    } else {
      const max = q.type === 'short' ? SHORT_ANSWER_MAX : PARAGRAPH_ANSWER_MAX;
      const problem = lengthProblem(value, 0, max);
      if (problem) return fail(problem.rule === 'max' ? 'max' : 'type', problem.limit);
    }
    out[q.id] = value;
  }
  return { ok: true, answers: out };
}

/**
 * US-057: ids of required questions with no answer, in form order. Whitespace-only text counts as
 * unanswered (SC-7 cleaning); a checkbox question needs at least one tick.
 */
export function missingRequiredIds(questions: readonly FormQuestionData[], answers: Readonly<Record<string, AnswerValue | undefined>>): string[] {
  return questions
    .filter((q) => {
      if (!q.required) return false;
      const a = answers[q.id];
      if (q.type === 'checkboxes') return !Array.isArray(a) || a.length === 0;
      return typeof a !== 'string' || cleanText(a) === '';
    })
    .map((q) => q.id);
}
