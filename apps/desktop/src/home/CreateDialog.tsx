// B1 "Create new" dialog: Class or Event, Name (80 code points), Create and Cancel.
import { ITEM_NAME_MAX, cleanItemName, textLength, type ItemKind } from '@askfeedback/shared';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client.ts';
import { createItem } from '../items/itemsApi.ts';
import type { ItemSummary } from '../items/types.ts';
import { useConnectivity } from '../banners/Connectivity.tsx';
import { useSession } from '../session/Session.tsx';
import { errorText } from '../session/Session.tsx';

export const COUNTER_FROM = 70;

/** Cut to at most `max` code points (never in the middle of a character). */
export function clampName(s: string, max = ITEM_NAME_MAX): string {
  const chars = [...s];
  return chars.length <= max ? s : chars.slice(0, max).join('');
}

export interface CreateDialogProps {
  onCreated(item: ItemSummary): void;
  onClose(): void;
}

export function CreateDialog({ onCreated, onClose }: CreateDialogProps) {
  const { api } = useSession();
  const { needsServer } = useConnectivity();
  const [kind, setKind] = useState<ItemKind>('class');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => nameRef.current?.focus(), []);

  const trimmed = cleanItemName(name);
  const count = textLength(name);

  const submit = async () => {
    // A ref, not state: two clicks in one tick still send one request (US-013-AC7).
    if (inFlight.current || trimmed === '') return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      onCreated(await createItem(api, kind, trimmed));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : errorText(err));
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="scrim" onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="New class or event" className="dialog create-dialog">
        <h2 className="dialog-title">Create new</h2>
        <div className="kind-pick">
          <button type="button" className="kind-opt" aria-pressed={kind === 'class'} onClick={() => setKind('class')}>
            <span className="kind-opt-name">Class</span>
            <span>Audience asks questions. Each question appears as a bubble.</span>
          </button>
          <button type="button" className="kind-opt" aria-pressed={kind === 'event'} onClick={() => setKind('event')}>
            <span className="kind-opt-name">Event</span>
            <span>Audience answers a feedback form you build.</span>
          </button>
        </div>
        <div className="panel">
          <label htmlFor="item-name" className="field-label">
            Name
          </label>
          <input
            id="item-name"
            ref={nameRef}
            className="text-field"
            type="text"
            value={name}
            placeholder="For example: Contracts 101, Tuesday"
            aria-invalid={error ? true : undefined}
            aria-describedby="item-name-hint"
            onChange={(e) => setName(clampName(e.target.value))}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
          />
          <div id="item-name-hint" className="muted small">
            One QR code is made for it and never changes.
          </div>
          {count >= COUNTER_FROM ? (
            <div className="muted small" data-testid="name-counter">
              {count} / {ITEM_NAME_MAX}
            </div>
          ) : null}
          {error ? (
            <div role="alert" className="hint-bad">
              {error}
            </div>
          ) : null}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-primary" disabled={busy || trimmed === '' || !!needsServer} title={needsServer} onClick={() => void submit()}>
            Create
          </button>
        </div>
      </div>
    </div>
  );
}
