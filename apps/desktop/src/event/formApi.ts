// Event form calls (SC-9) through the S6 api client: read the form with the item, replace it with PUT.
import type { QuestionType } from '@askfeedback/shared';
import type { Api } from '../api/client.ts';

export interface FormQuestion {
  id: string;
  text: string;
  type: QuestionType;
  required: boolean;
  options: string[];
}

export interface EventForm {
  title: string;
  description: string;
  version: number;
  questions: FormQuestion[];
}

const TYPES = new Set(['short', 'paragraph', 'multiple_choice', 'checkboxes']);

/** A form of the SC-9 shape, or null. Used on GET and on the `detail` of FORM_STALE. */
export function asForm(v: unknown): EventForm | null {
  const f = v as Partial<EventForm> | null;
  if (!f || typeof f.title !== 'string' || typeof f.description !== 'string' || typeof f.version !== 'number' || !Array.isArray(f.questions)) return null;
  const ok = f.questions.every((q) => q && typeof q.id === 'string' && typeof q.text === 'string' && TYPES.has(q.type) && typeof q.required === 'boolean' && Array.isArray(q.options));
  return ok ? (f as EventForm) : null;
}

/** GET /api/items/:id, the `form` of an event. A body of the wrong shape counts as a failure. */
export async function getEventForm(api: Api, itemId: string, signal?: AbortSignal): Promise<EventForm> {
  const { body } = await api.request<{ form?: unknown }>('GET', `/api/items/${encodeURIComponent(itemId)}`, { signal });
  const form = asForm(body?.form);
  if (!form) throw new Error('The server sent a form this app does not understand.');
  return form;
}

export type FormBody = Omit<EventForm, 'questions'> & { questions: Array<Omit<FormQuestion, 'id'> & { id: string }> };

/** PUT /api/items/:id/form → the new version. */
export async function putForm(api: Api, itemId: string, body: FormBody): Promise<number> {
  const { body: res } = await api.request<{ version: number }>('PUT', `/api/items/${encodeURIComponent(itemId)}/form`, { body, bodyRoute: 'PUT /api/items/:id/form' });
  return res.version;
}
