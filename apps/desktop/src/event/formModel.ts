// The builder's draft: what the host edits, and how it becomes a PUT body (SC-6).
import type { QuestionType } from '@askfeedback/shared';
import { cleanText } from '@askfeedback/shared';
import type { EventForm, FormBody } from './formApi.ts';

export interface DraftQuestion {
  id: string;
  text: string;
  type: QuestionType;
  required: boolean;
  options: string[];
}

export interface Draft {
  title: string;
  description: string;
  questions: DraftQuestion[];
}

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 500;
export const DESCRIPTION_COUNTER_FROM = 450;

export const toDraft = (f: EventForm, itemName: string): Draft => ({
  title: f.title === '' ? itemName : f.title,
  description: f.description,
  questions: f.questions.map((q) => ({ ...q, options: [...q.options] })),
});

export const titleMissing = (d: Draft): boolean => cleanText(d.title) === '';

export function toBody(d: Draft, version: number): FormBody {
  return {
    title: d.title,
    description: d.description,
    version,
    questions: d.questions.map((q) => ({ id: q.id, text: q.text, type: q.type, required: q.required, options: q.options })),
  };
}
