// Session calls (SC-9): live feed, Start, Stop, hide. Everything goes through the S6 api client.
import type { Api } from '../api/client.ts';

export interface Sitting {
  id: string;
  startedAt: number;
  stoppedAt: number | null;
  stopReason: 'host' | 'auto' | null;
  tabTitle: string;
}

export interface LiveQuestion {
  id: string;
  seq: number;
  text: string;
  receivedAt: number;
}

export interface LiveResponse {
  open: boolean;
  sitting: Sitting | null;
  count: number;
  lastAt: number | null;
  questions: LiveQuestion[];
  hiddenIds: string[];
  cursor: number;
  pendingWrites: number;
  google: { state: string; lastError: string | null; lastSuccessAt: string | null };
}

const enc = encodeURIComponent;

function isLive(v: unknown): v is LiveResponse {
  const r = v as Partial<LiveResponse> | null;
  return !!r && typeof r.open === 'boolean' && Array.isArray(r.questions) && typeof r.cursor === 'number' && typeof r.count === 'number' && !!r.google;
}

/** GET /api/items/:id/live?after=<seq>. A body of the wrong shape counts as a failed poll. */
export async function getLive(api: Api, itemId: string, after: number, signal?: AbortSignal): Promise<LiveResponse> {
  const { body } = await api.request<LiveResponse>('GET', `/api/items/${enc(itemId)}/live?after=${after}`, { signal });
  if (!isLive(body)) throw new Error('The server sent a live feed this app does not understand.');
  return { ...body, hiddenIds: Array.isArray(body.hiddenIds) ? body.hiddenIds : [], sitting: body.sitting ?? null, pendingWrites: body.pendingWrites ?? 0 };
}

/** POST start. 200 with the sitting, also when one was already open (US-023-AC3). */
export async function startSession(api: Api, itemId: string): Promise<Sitting> {
  const { body } = await api.request<{ sitting: Sitting }>('POST', `/api/items/${enc(itemId)}/session/start`);
  return body.sitting;
}

/** POST stop. 200 also when it was already stopped. */
export async function stopSession(api: Api, itemId: string): Promise<void> {
  await api.request('POST', `/api/items/${enc(itemId)}/session/stop`);
}

export async function hideQuestion(api: Api, itemId: string, questionId: string): Promise<void> {
  await api.request('POST', `/api/items/${enc(itemId)}/questions/${enc(questionId)}/hide`);
}
