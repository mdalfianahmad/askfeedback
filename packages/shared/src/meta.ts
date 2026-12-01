// SC-5 item status and meta strings. Counts come from the relay.
import type { ItemKind } from './codes.ts';
import { formatDate } from './time.ts';

export interface ItemCounts {
  kind: ItemKind;
  sittingsCount: number;
  submissionsCount: number;
  questionCount: number;
  lastRunAt: number | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const lastRun = (at: number | null) => (at === null ? '' : ` Last run ${formatDate(at)}.`);

export function itemMeta(item: ItemCounts): string {
  if (item.kind === 'class') {
    if (item.sittingsCount === 0) return 'New. No questions yet.';
    return (
      `${plural(item.sittingsCount, 'sitting', 'sittings')} held. ` +
      `${plural(item.submissionsCount, 'question', 'questions')} logged.` +
      lastRun(item.lastRunAt)
    );
  }
  if (item.sittingsCount === 0) {
    if (item.questionCount === 0) return 'New. Add your first question.';
    return `${plural(item.questionCount, 'feedback question', 'feedback questions')}. No responses yet.`;
  }
  return (
    `${plural(item.questionCount, 'feedback question', 'feedback questions')}. ` +
    `${plural(item.submissionsCount, 'response', 'responses')} logged.` +
    lastRun(item.lastRunAt)
  );
}

export function itemStatusText(status: 'open' | 'not_open'): 'Open now' | 'Not open' {
  return status === 'open' ? 'Open now' : 'Not open';
}

/** Label beside the live count. */
export function countLabel(kind: ItemKind, n: number): string {
  if (kind === 'class') return n === 1 ? 'question this sitting' : 'questions this sitting';
  return n === 1 ? 'respondent so far' : 'respondents so far';
}

/** US-041-AC2: "k options" on a collapsed question card. */
export function optionCountLabel(n: number): string {
  return n === 1 ? '1 option' : `${n} options`;
}

/** US-078: "{n} answers are" / "1 answer is", for the Google banners. */
export function savedAnswers(n: number): string {
  return n === 1 ? '1 answer is' : `${n} answers are`;
}

/** US-052-AC2: shown after a paste is cut to the limit. */
export function trimmedNotice(max: number): string {
  return `Trimmed to ${max} characters.`;
}

/** US-057-AC1: by the Submit button when required questions are unanswered. */
export function requiredNotice(missing: number): string {
  return missing === 1 ? 'Answer the required question above.' : 'Answer the required questions above.';
}
