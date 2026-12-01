// SC-6 form rules at Start and SC-8 sheet headers. The PUT body schema (schemas.ts) accepts drafts;
// these checks run when a sitting starts.
import type { ItemKind } from './codes.ts';
import { cleanText } from './text.ts';

export type QuestionType = 'short' | 'paragraph' | 'multiple_choice' | 'checkboxes';

export interface FormQuestionData {
  id: string;
  text: string;
  type: QuestionType;
  required: boolean;
  options: string[];
}

export type FormStartRule = 'text_empty' | 'options_missing' | 'option_empty' | 'options_duplicate' | 'too_many_questions';

/** SC-6: 1-30 questions to start a session. */
export const FORM_MAX_QUESTIONS = 30;
export const CHOICE_TYPES: ReadonlySet<QuestionType> = new Set(['multiple_choice', 'checkboxes']);

export interface FormStartProblem {
  questionIndex: number;
  rule: FormStartRule;
}

/** SC-6: two non-empty options that match after cleaning, ignoring case (empty options are a different problem). */
export function hasDuplicateOptions(options: readonly string[]): boolean {
  const seen = new Set<string>();
  for (const option of options) {
    const key = cleanText(option).toLowerCase();
    if (key === '') continue;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

/** SC-6: the first rule a form breaks at Start, or null. An empty form is FORM_EMPTY, checked separately. */
export function formStartProblem(questions: readonly FormQuestionData[]): FormStartProblem | null {
  for (let i = 0; i < questions.length; i++) {
    if (i >= FORM_MAX_QUESTIONS) return { questionIndex: i, rule: 'too_many_questions' };
    const q = questions[i]!;
    if (cleanText(q.text) === '') return { questionIndex: i, rule: 'text_empty' };
    if (!CHOICE_TYPES.has(q.type)) continue;
    if (q.options.length === 0) return { questionIndex: i, rule: 'options_missing' };
    const seen = new Set<string>();
    for (const option of q.options) {
      const key = cleanText(option).toLowerCase();
      if (key === '') return { questionIndex: i, rule: 'option_empty' };
      if (seen.has(key)) return { questionIndex: i, rule: 'options_duplicate' };
      seen.add(key);
    }
  }
  return null;
}

/** SC-8 header row for a sitting's tab. */
export function sheetHeader(kind: ItemKind, questions: readonly Pick<FormQuestionData, 'text'>[]): string[] {
  return kind === 'class' ? ['Date', 'Time', 'Class name', 'Question'] : ['Date', 'Time', 'Event name', ...questions.map((q) => q.text)];
}
