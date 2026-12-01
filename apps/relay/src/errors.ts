// SC-9 error envelope: { "error": { "code", "message", "detail"? } }.
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export interface ErrorEnvelope {
  error: { code: string; message: string; detail?: unknown };
}

export function envelope(code: string, message: string, detail?: unknown): ErrorEnvelope {
  return detail === undefined ? { error: { code, message } } : { error: { code, message, detail } };
}

export function fail(c: Context, status: ContentfulStatusCode, code: string, message: string, detail?: unknown): Response {
  return c.json(envelope(code, message, detail), status);
}

export const MESSAGES = {
  NOT_FOUND: 'There is nothing at this address.',
  MISCONFIGURED: 'This server is not set up correctly.',
  KEY_INVALID: 'The workspace key is not valid.',
  KEY_RATE_LIMITED: 'Too many wrong keys from this network. Try again later.',
  VALIDATION: 'The request is not valid.',
  WORKSPACE_EXISTS: 'This server already has a workspace.',
  SESSION_OPEN: 'Stop the session first.',
  INTERNAL: 'Something went wrong on the server.',
} as const;
