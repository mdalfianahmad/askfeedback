// Event answers checked against the sitting's question snapshot (US-074-AC2). The body schema
// cannot know the form, so the relay (and the phone) run this after parsing.
import type { FormQuestionData } from './form.ts';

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

export function checkAnswers(_questions: readonly FormQuestionData[], _answers: Readonly<Record<string, unknown>>): AnswerCheck {
  throw new Error('not implemented');
}
