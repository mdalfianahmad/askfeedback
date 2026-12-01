// Item shapes from SC-9 (GET /api/items). `spreadsheetUrl` is read but never cached (US-079-AC1).
import type { ItemKind } from '@askfeedback/shared';

export interface ItemSummary {
  id: string;
  kind: ItemKind;
  name: string;
  code: string;
  status: 'open' | 'not_open';
  archived: boolean;
  sittingsCount: number;
  submissionsCount: number;
  questionCount: number;
  lastRunAt: number | null;
  spreadsheetUrl: string | null;
  spreadsheetState: 'pending' | 'ready' | 'missing';
  createdAt: number;
}

export interface ItemList {
  items: ItemSummary[];
  archivedCount: number;
}
