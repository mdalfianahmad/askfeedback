// SC-8 row content with SC-3 formats from packages/shared.
import type { FormQuestionData, ItemKind } from '@askfeedback/shared';

const TODO = (): never => {
  throw new Error('not implemented');
};

export interface RowSource {
  kind: ItemKind;
  nameSnapshot: string;
  questions: readonly FormQuestionData[];
  receivedAt: number;
  payloadJson: string;
}

export function rowValues(_src: RowSource): string[] {
  return TODO();
}
