// Event builder (B5): form title and description, the question cards, autosave, Start collecting responses.
import { clipToLimit, textLength } from '@askfeedback/shared';
import { ItemHeader } from '../items/ItemHeader.tsx';
import { useItem } from '../items/useItem.ts';
import type { SaveStatus } from './autosave.ts';
import { DESCRIPTION_COUNTER_FROM, DESCRIPTION_MAX, TITLE_MAX, titleMissing } from './formModel.ts';
import { useFormDraft } from './useFormDraft.ts';
import './builder.css';

export const INTRO_KEPT =
  "These questions were kept from the last time you ran this event. Edit or delete any of them. Each question becomes a column in this event's spreadsheet.";
export const INTRO_NEW = "Add the questions people will answer. Each question becomes a column in this event's spreadsheet.";
export const TITLE_MISSING = 'Add a form title.';

export const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: 'Changes save as you type',
  pending: 'Changes save as you type',
  invalid: 'Not saved yet.',
  saving: 'Saving…',
  saved: 'All changes saved',
  failed: 'Not saved yet. Retrying…',
  stale: 'Not saved yet.',
  locked: 'Not saved yet.',
};

export function EventBuilder({ itemId }: { itemId: string }) {
  const { item, name, update } = useItem(itemId);
  const form = useFormDraft(itemId, name);
  const draft = form.view?.draft ?? null;
  const status: SaveStatus = form.view?.status ?? 'idle';

  return (
    <div className="page builder-page">
      <span className="sr-only" data-testid="screen-name">
        Event builder
      </span>
      <div className="page-inner builder-inner">
        <ItemHeader
          item={item}
          title={name}
          onRenamed={update}
          above={
            <div className="builder-eyebrow">
              <span className="kind-tag event-tag">EVENT</span>
              <span className="save-status" role="status">
                {SAVE_TEXT[status]}
              </span>
            </div>
          }
        />
        {form.loadError ? (
          <div role="alert" className="hint-bad">
            {form.loadError}
          </div>
        ) : null}
        {draft ? (
          <div className="builder-body">
            <section className="form-head" aria-label="Form">
              <input
                className="plain form-title"
                aria-label="Form title"
                aria-invalid={titleMissing(draft) || undefined}
                value={draft.title}
                onChange={(e) => form.edit((d) => ({ ...d, title: clipToLimit(e.target.value, TITLE_MAX).text }))}
              />
              {titleMissing(draft) ? <div className="hint-bad">Add a form title.</div> : null}
              <textarea
                className="plain form-description"
                aria-label="Form description"
                rows={2}
                value={draft.description}
                onChange={(e) => form.edit((d) => ({ ...d, description: clipToLimit(e.target.value, DESCRIPTION_MAX).text }))}
              />
              {textLength(draft.description) >= DESCRIPTION_COUNTER_FROM ? (
                <div className="muted small counter-note">
                  {textLength(draft.description)} / {DESCRIPTION_MAX}
                </div>
              ) : null}
            </section>
            <div className="intro-note">{(item?.sittingsCount ?? 0) >= 1 ? INTRO_KEPT : INTRO_NEW}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
