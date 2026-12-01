// Item calls (SC-9) through the S6 api client. Nothing here calls fetch.
import type { Api } from '../api/client.ts';
import type { ItemList, ItemSummary } from './types.ts';

function isItem(v: unknown): v is ItemSummary {
  const i = v as Partial<ItemSummary> | null;
  return !!i && typeof i.id === 'string' && typeof i.name === 'string' && (i.kind === 'class' || i.kind === 'event');
}

/** GET /api/items, or ?archived=1 for the archived ones. An answer of the wrong shape counts as a failed poll. */
export async function listItems(api: Api, signal?: AbortSignal, archived = false): Promise<ItemList> {
  const { body } = await api.request<Partial<ItemList>>('GET', archived ? '/api/items?archived=1' : '/api/items', { signal });
  if (!body || !Array.isArray(body.items) || !body.items.every(isItem)) throw new Error('The server sent a list this app does not understand.');
  return { items: body.items, archivedCount: typeof body.archivedCount === 'number' ? body.archivedCount : 0 };
}

export async function getItem(api: Api, id: string, signal?: AbortSignal): Promise<ItemSummary> {
  const { body } = await api.request<ItemSummary>('GET', `/api/items/${encodeURIComponent(id)}`, { signal });
  if (!isItem(body)) throw new Error('The server sent an item this app does not understand.');
  return body;
}

export async function createItem(api: Api, kind: 'class' | 'event', name: string): Promise<ItemSummary> {
  return (await api.request<ItemSummary>('POST', '/api/items', { body: { kind, name }, bodyRoute: 'POST /api/items' })).body;
}

export async function renameItem(api: Api, id: string, name: string): Promise<ItemSummary> {
  return (await api.request<ItemSummary>('PATCH', `/api/items/${encodeURIComponent(id)}`, { body: { name }, bodyRoute: 'PATCH /api/items/:id' })).body;
}

export async function archiveItem(api: Api, id: string, archived: boolean): Promise<ItemSummary> {
  return (await api.request<ItemSummary>('PATCH', `/api/items/${encodeURIComponent(id)}`, { body: { archived }, bodyRoute: 'PATCH /api/items/:id' })).body;
}

export async function deleteItem(api: Api, id: string): Promise<void> {
  await api.request('DELETE', `/api/items/${encodeURIComponent(id)}`);
}
