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
  /** US-043-AC2: the options a choice question had before it became a text question (never sent). */
  kept?: string[];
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

export const FORM_MAX_QUESTIONS = 30;
export const LIMIT_NOTE = 'Up to 30 questions.';

export const TYPE_LABELS: Record<QuestionType, string> = {
  short: 'Short answer',
  paragraph: 'Paragraph',
  multiple_choice: 'Multiple choice',
  checkboxes: 'Checkboxes',
};
export const TYPE_ORDER: readonly QuestionType[] = ['short', 'paragraph', 'multiple_choice', 'checkboxes'];

/** A fresh question ID. The relay keeps IDs it knows and replaces the rest. */
export function newQuestionId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return 'fqn_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** US-041-AC1: appended at the end. */
export function addQuestion(d: Draft): { draft: Draft; id: string } {
  const q: DraftQuestion = { id: newQuestionId(), text: 'Untitled question', type: 'short', required: false, options: [] };
  return { draft: { ...d, questions: [...d.questions, q] }, id: q.id };
}

/** US-041-AC3: a copy directly below, with a new ID. */
export function duplicateAt(d: Draft, index: number): { draft: Draft; id: string } {
  const src = d.questions[index]!;
  const copy: DraftQuestion = { ...src, id: newQuestionId(), options: [...src.options] };
  const questions = [...d.questions];
  questions.splice(index + 1, 0, copy);
  return { draft: { ...d, questions }, id: copy.id };
}

/** US-041-AC4: removes one question; `next` is the previous one's ID, or the next one's if it was first. */
export function removeAt(d: Draft, index: number): { draft: Draft; removed: DraftQuestion; next: string | null } {
  const questions = d.questions.filter((_, i) => i !== index);
  const neighbour = questions[index - 1] ?? questions[index] ?? null;
  return { draft: { ...d, questions }, removed: d.questions[index]!, next: neighbour?.id ?? null };
}

/** US-041-AC4: Undo puts the question back at its old position. */
export function insertAt(d: Draft, index: number, q: DraftQuestion): Draft {
  const questions = [...d.questions];
  questions.splice(Math.min(index, questions.length), 0, q);
  return { ...d, questions };
}

export function updateQuestion(d: Draft, id: string, fn: (q: DraftQuestion) => DraftQuestion): Draft {
  return { ...d, questions: d.questions.map((q) => (q.id === id ? fn(q) : q)) };
}

export const isChoice = (t: QuestionType): boolean => t === 'multiple_choice' || t === 'checkboxes';

export const OPTION_MAX = 100;
export const OPTIONS_MAX = 20;

/** US-043-AC1/AC2: switching type. Choice to text keeps the options aside; text to choice brings them back. */
export function switchType(q: DraftQuestion, to: QuestionType): DraftQuestion {
  if (q.type === to) return q;
  const from = isChoice(q.type);
  const toChoice = isChoice(to);
  if (from && toChoice) return { ...q, type: to };
  if (from) return { ...q, type: to, options: [], kept: q.options };
  if (toChoice) {
    const { kept, ...rest } = q;
    return { ...rest, type: to, options: kept && kept.length > 0 ? kept : ['Option 1'] };
  }
  return { ...q, type: to };
}

/** US-043-AC4: two non-empty options that match after trimming, ignoring case. */
export function hasDuplicateOptions(options: readonly string[]): boolean {
  const seen = new Set<string>();
  for (const o of options) {
    const key = cleanText(o).toLowerCase();
    if (key === '') continue;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

/** US-042-AC2: the question at `from` takes the place of the one at `to`; the others shift. */
export function moveTo(d: Draft, from: number, to: number): Draft {
  if (from === to || from < 0 || to < 0 || from >= d.questions.length || to >= d.questions.length) return d;
  const questions = [...d.questions];
  const [q] = questions.splice(from, 1);
  questions.splice(to, 0, q!);
  return { ...d, questions };
}
