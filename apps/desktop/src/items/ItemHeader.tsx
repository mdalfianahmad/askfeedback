// Header of every item screen: "All classes and events", the title with inline rename, and the More menu
// (Rename, Archive, Delete with their confirmations). S8 and S9 build their screens around it.
import { ITEM_NAME_MAX, cleanItemName, textLength } from '@askfeedback/shared';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '../api/client.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useConnectivity } from '../banners/Connectivity.tsx';
import { SHEET_MISSING } from '../banners/copy.ts';
import { Banner } from '../banners/Banner.tsx';
import { clampName } from '../home/CreateDialog.tsx';
import { forgetItem } from '../home/cache.ts';
import { QrFullscreenChip } from '../qr/QrFullscreenChip.tsx';
import { errorText, useSession } from '../session/Session.tsx';
import { qrClose } from '../native/qrSession.ts';
import { archiveItem, deleteItem, renameItem } from './itemsApi.ts';
import type { ItemSummary } from './types.ts';

export const STOP_FIRST = 'Stop the session first.';

export interface ItemHeaderProps {
  /** The item once loaded; null while only the cached name is known. */
  item: ItemSummary | null | undefined;
  /** The name to show: the item's, or the cached one. */
  title: string | null;
  onRenamed?: (item: ItemSummary) => void;
  /** Above the title (kind tag, status). */
  above?: ReactNode;
  /** Between the title and More, so the tab order is back, actions, More. */
  actions?: ReactNode;
  /** Below the title (subtitle). */
  below?: ReactNode;
}

type Confirm = 'archive' | 'delete' | null;

export function ItemHeader({ item, title, onRenamed, above, actions, below }: ItemHeaderProps) {
  const { navigate, api } = useSession();
  const { needsServer } = useConnectivity();
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState('');
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [menuAlign, setMenuAlign] = useState<'right' | 'left'>('right');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const away = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [menuOpen]);
  // The menu opens under More, right-aligned. When the header wraps and More lands near the left edge, a
  // right-aligned menu would run off the window, so it is measured before paint and flipped to open rightwards.
  useLayoutEffect(() => {
    if (!menuOpen) {
      setMenuAlign('right');
      return;
    }
    const pop = popRef.current;
    if (pop && menuAlign === 'right' && pop.getBoundingClientRect().left < 0) setMenuAlign('left');
  }, [menuOpen, menuAlign]);
  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

  const run = async (fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : errorText(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const saveRename = () =>
    run(async () => {
      if (!item) return;
      const next = cleanItemName(draft);
      if (next === '') throw new Error('Type a name first.');
      if (next === item.name) {
        setRenaming(false);
        return;
      }
      const back = await renameItem(api, item.id, next);
      onRenamed?.({ ...item, ...back, name: back?.name ?? next });
      setRenaming(false);
    });

  const doArchive = () =>
    run(async () => {
      if (!item) return;
      setConfirm(null);
      await archiveItem(api, item.id, true);
      forgetItem(item.id);
      navigate({ name: 'home' });
    });

  const doDelete = () =>
    run(async () => {
      if (!item) return;
      setConfirm(null);
      await deleteItem(api, item.id);
      qrClose(item.id).catch(() => {});
      forgetItem(item.id);
      navigate({ name: 'home' });
    });

  const open = item?.status === 'open';
  const name = title ?? '';

  return (
    <header className="item-header">
      <a
        href="#home"
        className="back-link"
        onClick={(e) => {
          e.preventDefault();
          navigate({ name: 'home' });
        }}
      >
        All classes and events
      </a>
      <QrFullscreenChip />
      {above}
      <div className="item-title-row">
        {renaming ? (
          <div className="rename-row">
            <input
              ref={inputRef}
              className="text-field rename-input"
              type="text"
              aria-label="Name"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(clampName(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveRename();
                if (e.key === 'Escape') setRenaming(false);
              }}
            />
            {textLength(draft) >= 70 ? (
              <span className="muted small">
                {textLength(draft)} / {ITEM_NAME_MAX}
              </span>
            ) : null}
            <button type="button" className="btn-primary" disabled={busy || cleanItemName(draft) === ''} onClick={() => void saveRename()}>
              Save
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setRenaming(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <h1 className="serif-title" title={name}>
            {name || ' '}
          </h1>
        )}
        {actions}
        <div className="more" ref={menuRef} onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)}>
          <button type="button" className="btn-secondary" aria-haspopup="menu" aria-expanded={menuOpen} disabled={!item} onClick={() => setMenuOpen((o) => !o)}>
            More
          </button>
          {menuOpen ? (
            <div role="menu" ref={popRef} className={menuAlign === 'left' ? 'menu menu-left' : 'menu'}>
              <button
                type="button"
                role="menuitem"
                disabled={busy || !!needsServer}
                title={needsServer}
                onClick={() => {
                  setMenuOpen(false);
                  setError(null);
                  setDraft(name);
                  setRenaming(true);
                }}
              >
                Rename
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={open || busy || !!needsServer}
                title={needsServer}
                onClick={() => {
                  setMenuOpen(false);
                  setConfirm('archive');
                }}
              >
                Archive
                {open ? <span className="menu-hint">{STOP_FIRST}</span> : null}
              </button>
              <button
                type="button"
                role="menuitem"
                className="danger-text"
                disabled={busy || !!needsServer}
                title={needsServer}
                onClick={() => {
                  setMenuOpen(false);
                  setConfirm('delete');
                }}
              >
                Delete
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {below}
      {item?.spreadsheetState === 'missing' ? (
        <div className="sheet-missing">
          <Banner variant="amber">{SHEET_MISSING}</Banner>
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="hint-bad">
          {error}
        </div>
      ) : null}
      {confirm === 'archive' ? (
        <ConfirmDialog
          message={`Archive ${name}? It disappears from Home. Its QR code shows 'Not open right now' until you unarchive it.`}
          confirmLabel="Archive"
          onConfirm={() => void doArchive()}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
      {confirm === 'delete' ? (
        <ConfirmDialog
          message={`Delete ${name}? Its QR code stops working for good. The spreadsheet stays in Google Drive.`}
          confirmLabel="Delete"
          danger
          onConfirm={() => void doDelete()}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </header>
  );
}
