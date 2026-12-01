// The only network code in the phone app. Every request goes to the relay that served the page (same origin).
import { classSubmissionBody, eventSubmissionBody, type FormQuestionData } from '@askfeedback/shared';
import { deviceId } from './ids.ts';

/** US-055-AC1: a request with no answer for 10 seconds is treated as a network error. */
export const TIMEOUT_MS = 10_000;

export interface PublicItem {
  kind: 'class' | 'event';
  name: string;
  open: boolean;
  sittingId: string | null;
  form?: { title: string; description: string; questions: FormQuestionData[] };
}

export interface ApiError {
  code: string;
  message: string;
}

export type Fetched<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; reason: 'network' }
  | { ok: false; reason: 'http'; status: number; error: ApiError | null };

async function request<T>(url: string, init: RequestInit): Promise<Fetched<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text === '' ? null : JSON.parse(text);
    } catch {
      json = null;
    }
    if (res.ok) return { ok: true, status: res.status, data: json as T };
    const e = (json as { error?: Partial<ApiError> } | null)?.error;
    const error = e && typeof e.code === 'string' && typeof e.message === 'string' ? { code: e.code, message: e.message } : null;
    return { ok: false, reason: 'http', status: res.status, error };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export const getItem = (code: string) => request<PublicItem>(`/api/public/items/${code}`, { method: 'GET' });

export interface ClassPayload {
  submissionId: string;
  sittingId: string | null;
  text: string;
}
export interface EventPayload {
  submissionId: string;
  sittingId: string | null;
  answers: Record<string, string | string[]>;
}

export type SubmitResult =
  | { kind: 'sent' }
  | { kind: 'closed' }
  | { kind: 'changed' }
  | { kind: 'network' }
  | { kind: 'limited' }
  | { kind: 'server'; status: number }
  | { kind: 'rejected'; message: string };

const REJECTED_FALLBACK = "This can't be sent. Check what you typed and try again.";

/**
 * US-092-AC6 (phone half): the body is parsed with the shared zod schema before it is sent. A body
 * the schema refuses is never posted. The relay stays the authority.
 */
export async function submit(code: string, payload: ClassPayload | EventPayload): Promise<SubmitResult> {
  const parsed = ('text' in payload ? classSubmissionBody : eventSubmissionBody).safeParse(payload);
  if (!parsed.success) return { kind: 'rejected', message: REJECTED_FALLBACK };
  const res = await request<unknown>(`/api/public/items/${code}/submissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Device-Id': deviceId() },
    body: JSON.stringify(parsed.data),
  });
  if (res.ok) return { kind: 'sent' };
  if (res.reason === 'network') return { kind: 'network' };
  if (res.status === 409 && res.error?.code === 'SESSION_CLOSED') return { kind: 'closed' };
  if (res.status === 409 && res.error?.code === 'FORM_CHANGED') return { kind: 'changed' };
  if (res.status === 429) return { kind: 'limited' };
  if (res.status >= 500) return { kind: 'server', status: res.status };
  return { kind: 'rejected', message: res.error?.message ?? REJECTED_FALLBACK };
}
