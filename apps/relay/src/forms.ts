// Event forms: the stored form (SC-9 `form`) read in one place.
import type { FormQuestionData } from '@askfeedback/shared';

export interface FormItemRow {
  id: string;
  name: string;
  form_title: string | null;
  form_description: string | null;
  form_version: number;
}

export async function loadQuestions(db: D1Database, itemId: string): Promise<FormQuestionData[]> {
  const rows = await db
    .prepare('SELECT id, text, type, required, options_json FROM form_questions WHERE item_id = ? ORDER BY position')
    .bind(itemId)
    .all<{ id: string; text: string; type: FormQuestionData['type']; required: number; options_json: string }>();
  return rows.results.map((q) => ({ id: q.id, text: q.text, type: q.type, required: q.required === 1, options: JSON.parse(q.options_json) as string[] }));
}

/** The host `form` object: `{title, description, version, questions}`. */
export async function loadForm(db: D1Database, item: FormItemRow) {
  return {
    title: item.form_title ?? item.name,
    description: item.form_description ?? '',
    version: item.form_version,
    questions: await loadQuestions(db, item.id),
  };
}
