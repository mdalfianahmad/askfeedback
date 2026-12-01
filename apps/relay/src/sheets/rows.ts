// SC-8 row content with SC-3 formats from packages/shared.
import { formatDate, formatSheetTime } from '@askfeedback/shared';
import type { FormQuestionData, ItemKind } from '@askfeedback/shared';

export interface RowSource {
  kind: ItemKind;
  nameSnapshot: string;
  questions: readonly FormQuestionData[];
  receivedAt: number;
  payloadJson: string;
}

/** One answer cell: text as given; checkboxes as the selected option texts in option order, joined ", ". */
function cell(q: FormQuestionData, answer: unknown): string {
  if (Array.isArray(answer)) {
    const picked = new Set(answer.filter((a): a is string => typeof a === 'string'));
    return q.options.filter((o) => picked.has(o)).join(', ');
  }
  return typeof answer === 'string' ? answer : '';
}

/**
 * SC-8: class `Date | Time | Class name | Question`; event `Date | Time | Event name | <answers in
 * the order snapshotted at Start>`. Date and Time are the receipt time in SGT (SC-3); the name is
 * the one snapshotted at Start.
 */
export function rowValues(src: RowSource): string[] {
  const head = [formatDate(src.receivedAt), formatSheetTime(src.receivedAt), src.nameSnapshot];
  const payload = JSON.parse(src.payloadJson) as { text?: unknown; answers?: Record<string, unknown> };
  if (src.kind === 'class') return [...head, typeof payload.text === 'string' ? payload.text : ''];
  const answers = payload.answers ?? {};
  return [...head, ...src.questions.map((q) => cell(q, answers[q.id]))];
}
