// US-079: what Home keeps between launches. A whitelist: no key, no spreadsheet or other URLs, no codes.
import { homeCache } from '../session/homeCache.ts';
import type { ItemList, ItemSummary } from '../items/types.ts';

export type CachedItem = Pick<
  ItemSummary,
  'id' | 'kind' | 'name' | 'status' | 'archived' | 'sittingsCount' | 'submissionsCount' | 'questionCount' | 'lastRunAt' | 'createdAt'
>;

export interface CachedHome {
  items: CachedItem[];
  archivedCount: number;
}

export function toCached(i: ItemSummary): CachedItem {
  return {
    id: i.id,
    kind: i.kind,
    name: i.name,
    status: i.status,
    archived: i.archived,
    sittingsCount: i.sittingsCount,
    submissionsCount: i.submissionsCount,
    questionCount: i.questionCount,
    lastRunAt: i.lastRunAt,
    createdAt: i.createdAt,
  };
}

export function saveHome(list: ItemList): void {
  homeCache.set({ items: list.items.map(toCached), archivedCount: list.archivedCount } satisfies CachedHome);
}

export function loadHome(): CachedHome | null {
  const v = homeCache.get() as Partial<CachedHome> | null;
  if (!v || !Array.isArray(v.items)) return null;
  const items = v.items.filter((i): i is CachedItem => !!i && typeof i.id === 'string' && typeof i.name === 'string' && (i.kind === 'class' || i.kind === 'event'));
  return { items, archivedCount: typeof v.archivedCount === 'number' ? v.archivedCount : 0 };
}
