// Drafts live in sessionStorage (US-054-AC2, US-055-AC3, US-059-AC2, US-060-AC3); the thank-you memory in localStorage (US-058).
import { readItem, removeItem, writeItem } from './storage.ts';
import { randomHex32 } from './ids.ts';

export type Answers = Record<string, string | string[]>;

export interface Draft {
  /** Created when composing starts, kept for every retry, replaced only after success or "ask/send another". */
  submissionId: string;
  /** Class question text. */
  text: string;
  /** Event answers by question id, and the type each was given for (US-059-AC2: restored only for the same id and type). */
  answers: Answers;
  types: Record<string, string>;
}

const key = (code: string) => `af.draft.${code}`;
const doneKey = (code: string) => `af.done.${code}`;
const HEX32 = /^[0-9a-f]{32}$/;

export const newDraft = (): Draft => ({ submissionId: randomHex32(), text: '', answers: {}, types: {} });

export function loadDraft(code: string): Draft | null {
  const raw = readItem('sessionStorage', key(code));
  if (raw === null) return null;
  try {
    const d = JSON.parse(raw) as Partial<Draft> | null;
    if (!d || typeof d.submissionId !== 'string' || !HEX32.test(d.submissionId)) return null;
    return {
      submissionId: d.submissionId,
      text: typeof d.text === 'string' ? d.text : '',
      answers: d.answers && typeof d.answers === 'object' ? d.answers : {},
      types: d.types && typeof d.types === 'object' ? d.types : {},
    };
  } catch {
    return null;
  }
}

export const saveDraft = (code: string, draft: Draft): void => writeItem('sessionStorage', key(code), JSON.stringify(draft));
export const clearDraft = (code: string): void => removeItem('sessionStorage', key(code));

/** US-058-AC2/AC3: the sitting this device already sent feedback for, per code. */
export const doneSitting = (code: string): string | null => readItem('localStorage', doneKey(code));
export const rememberDone = (code: string, sittingId: string): void => writeItem('localStorage', doneKey(code), sittingId);
