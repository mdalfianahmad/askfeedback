// SC-6 form rules at Start and SC-8 sheet headers. The PUT body schema (schemas.ts) accepts drafts;
// these checks run when a sitting starts.
import type { ItemKind } from './codes.ts';

export type QuestionType = 'short' | 'paragraph' | 'multiple_choice' | 'checkboxes';

export interface FormQuestionData {
  id: string;
  text: string;
  type: QuestionType;
  required: boolean;
  options: string[];
}

export type FormStartRule = 'text_empty' | 'options_missing' | 'option_empty' | 'options_duplicate' | 'too_many_questions';

export interface FormStartProblem {
  questionIndex: number;
  rule: FormStartRule;
}

/** SC-6: the first rule a form breaks at Start, or null. An empty form is FORM_EMPTY, checked separately. */
export function formStartProblem(_questions: readonly FormQuestionData[]): FormStartProblem | null {
  throw new Error('not implemented');
}

/** SC-8 header row for a sitting's tab. */
export function sheetHeader(_kind: ItemKind, _questions: readonly Pick<FormQuestionData, 'text'>[]): string[] {
  throw new Error('not implemented');
}
