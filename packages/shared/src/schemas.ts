// SC-9 request bodies. One schema per body; relay, phone and desktop import these.
import { z } from 'zod';
import { CODE_ALPHABET, KEY_LENGTH } from './codes.ts';
import { ITEM_NAME_MAX, cleanItemName, cleanText, textLength } from './text.ts';

// The desktop and phone CSPs forbid eval. Without this, zod probes `new Function` on first parse and the
// webview reports a script-src violation even though the probe's throw is caught.
z.config({ jitless: true });

/** A string cleaned by SC-7 whose code-point length is within [min, max]. */
const cleaned = (min: number, max: number) =>
  z
    .string()
    .transform(cleanText)
    .refine((s) => textLength(s) >= min && textLength(s) <= max, {
      message: `must be ${min}-${max} characters`,
    });

const normalisedKey = z.string().regex(new RegExp(`^[${CODE_ALPHABET}]{${KEY_LENGTH}}$`), 'invalid key');

export const workspaceCreateBody = z.strictObject({ key: normalisedKey });
export const workspaceRotateBody = z.strictObject({ newKey: normalisedKey });

export const itemKind = z.enum(['class', 'event']);
/** US-014: cleaned, newlines as spaces, 1-80 code points. */
const itemName = z
  .string()
  .transform(cleanItemName)
  .refine((s) => textLength(s) >= 1 && textLength(s) <= ITEM_NAME_MAX, { message: `name must be 1-${ITEM_NAME_MAX} characters` });

export const itemCreateBody = z.strictObject({ kind: itemKind, name: itemName });

export const itemPatchBody = z.union([
  z.strictObject({ name: itemName }),
  z.strictObject({ archived: z.boolean() }),
]);

export const questionType = z.enum(['short', 'paragraph', 'multiple_choice', 'checkboxes']);
const CHOICE_TYPES = new Set(['multiple_choice', 'checkboxes']);

export const formQuestion = z
  .strictObject({
    id: z.string().optional(),
    text: cleaned(1, 300),
    type: questionType,
    required: z.boolean(),
    options: z.array(cleaned(1, 100)),
  })
  .superRefine((q, ctx) => {
    if (!CHOICE_TYPES.has(q.type)) {
      if (q.options.length > 0) ctx.addIssue({ code: 'custom', path: ['options'], message: 'text questions have no options' });
      return;
    }
    if (q.options.length < 1 || q.options.length > 20) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'choice questions need 1-20 options' });
    }
    const seen = new Set<string>();
    q.options.forEach((o, i) => {
      const k = o.toLowerCase();
      if (seen.has(k)) ctx.addIssue({ code: 'custom', path: ['options', i], message: 'options must be unique' });
      seen.add(k);
    });
  });

export const formPutBody = z.strictObject({
  title: cleaned(1, 120),
  description: cleaned(0, 500),
  questions: z.array(formQuestion).max(30),
  version: z.number().int().min(0),
});

const submissionId = z.string().regex(/^[0-9a-f]{32}$/, 'submissionId must be 32 lowercase hex characters');
const sittingId = z.string().min(1);

export const classSubmissionBody = z.strictObject({
  submissionId,
  sittingId,
  text: cleaned(1, 300),
});

const answer = z.union([cleaned(0, 2000), z.array(z.string())]);

export const eventSubmissionBody = z.strictObject({
  submissionId,
  sittingId,
  answers: z.record(z.string(), answer),
});

export const submissionBody = z.union([classSubmissionBody, eventSubmissionBody]);

/** Every SC-9 route that takes a body, keyed by method and path. */
export const requestBodySchemas = {
  'POST /api/workspace': workspaceCreateBody,
  'POST /api/workspace/rotate': workspaceRotateBody,
  'POST /api/items': itemCreateBody,
  'PATCH /api/items/:id': itemPatchBody,
  'PUT /api/items/:id/form': formPutBody,
  'POST /api/public/items/:code/submissions': submissionBody,
} as const;

export type WorkspaceCreateBody = z.infer<typeof workspaceCreateBody>;
export type WorkspaceRotateBody = z.infer<typeof workspaceRotateBody>;
export type ItemCreateBody = z.infer<typeof itemCreateBody>;
export type ItemPatchBody = z.infer<typeof itemPatchBody>;
export type FormPutBody = z.infer<typeof formPutBody>;
export type ClassSubmissionBody = z.infer<typeof classSubmissionBody>;
export type EventSubmissionBody = z.infer<typeof eventSubmissionBody>;
