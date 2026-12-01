// B1 Home: header, filter pills, cards, empty states, Show archived, Settings button.
import { useEffect, useState } from 'react';
import { appVersion } from '../native/app.ts';
import { useConnectivity } from '../banners/Connectivity.tsx';
import { useSession } from '../session/Session.tsx';
import { archiveItem } from '../items/itemsApi.ts';
import type { ItemSummary } from '../items/types.ts';
import type { Route } from '../router.ts';
import { CreateDialog } from './CreateDialog.tsx';
import { ItemCard } from './ItemCard.tsx';
import { homeNotice } from './homeNotice.ts';
import { useHomeItems } from './useHomeItems.ts';
import { UpdateBanner } from '../update/UpdateBanner.tsx';

type Filter = 'all' | 'class' | 'event';
const EMPTY: Record<Filter, string> = {
  all: 'No classes or events yet. Press New to make your first one.',
  class: 'No classes yet.',
  event: 'No events yet.',
};
export const PINK = '#6B0A0C';

export function GearIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

/** US-018-AC2: a class opens its screen; an event opens Live when open and the builder when not. */
export function routeForItem(i: { id: string; kind: 'class' | 'event'; status: 'open' | 'not_open' }): Route {
  if (i.kind === 'class') return { name: 'class', itemId: i.id };
  return { name: i.status === 'open' ? 'event' : 'builder', itemId: i.id };
}

export function Home() {
  const { navigate, api } = useSession();
  const home = useHomeItems();
  const { needsServer } = useConnectivity();
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [notice] = useState(() => homeNotice.take());
  useEffect(() => {
    let live = true;
    appVersion()
      .then((v) => live && setVersion(v))
      .catch(() => live && setVersion(null));
    return () => {
      live = false;
    };
  }, []);

  const shown = home.items.filter((i) => filter === 'all' || i.kind === filter);
  const unarchive = async (i: ItemSummary) => {
    try {
      const back = await archiveItem(api, i.id, false);
      home.patch((l) => ({ items: [...l.items, { ...i, ...back, archived: false }], archivedCount: Math.max(0, l.archivedCount - 1) }));
      home.dropArchived(i.id);
    } catch {
      // The next poll shows the truth; a failed unarchive leaves the card where it is.
    }
  };

  return (
    <div className="page">
      <div className="page-inner">
        <UpdateBanner />
        <div className="home-head">
          <div className="title-block">
            <div className="eyebrow-wide">Ask &amp; Feedback</div>
            <h1 className="serif-title big">
              Your classes and <em>events</em>
            </h1>
          </div>
          <div className="home-actions">
            <button type="button" className="btn-primary big new-btn" disabled={!!needsServer} title={needsServer} onClick={() => setCreating(true)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              New
            </button>
            <button type="button" className="icon-btn" aria-label="Settings" onClick={() => navigate({ name: 'settings' })}>
              <GearIcon />
            </button>
          </div>
        </div>
        {notice ? (
          <p role="status" className="home-notice">
            {notice}
          </p>
        ) : null}
        <div role="tablist" aria-label="Filter" className="pills">
          {(
            [
              ['all', 'All'],
              ['class', 'Classes'],
              ['event', 'Events'],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className="pill"
              style={filter === f ? { background: PINK, color: '#fff', borderColor: PINK } : undefined}
              onClick={() => setFilter(f)}
            >
              {label}
            </button>
          ))}
        </div>
        {home.live && shown.length === 0 ? (
          <p className="muted lead">{EMPTY[filter]}</p>
        ) : (
          <div className="card-grid">
            {shown.map((i) => (
              <ItemCard key={i.id} item={i} statusUnknown={home.fromCache} onOpen={() => navigate(routeForItem(i))} />
            ))}
          </div>
        )}
        {home.archivedCount > 0 ? (
          <div>
            <button type="button" className="link-btn" onClick={() => home.setShowArchived(!home.showArchived)}>
              {home.showArchived ? `Hide archived (${home.archivedCount})` : `Show archived (${home.archivedCount})`}
            </button>
          </div>
        ) : null}
        {home.showArchived && home.archived ? (
          <div className="card-grid">
            {home.archived
              .filter((i) => filter === 'all' || i.kind === filter)
              .map((i) => (
                <ItemCard key={i.id} item={i} onOpen={() => navigate(routeForItem(i))} onUnarchive={() => void unarchive(i)} />
              ))}
          </div>
        ) : null}
        <p className="version muted small" data-testid="app-version">
          {version ? `Version ${version}` : ' '}
        </p>
      </div>
      {creating ? (
        <CreateDialog
          onClose={() => setCreating(false)}
          onCreated={(item) => {
            setCreating(false);
            navigate(routeForItem(item));
          }}
        />
      ) : null}
    </div>
  );
}
