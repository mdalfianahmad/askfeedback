// Home data: the SC-10 10 s poll of GET /api/items, with the cache as the first paint.
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePoller } from '../api/usePoller.ts';
import type { ItemList, ItemSummary } from '../items/types.ts';
import { listItems } from '../items/itemsApi.ts';
import { googleFromStatus, useConnectivity, useReportPoll } from '../banners/Connectivity.tsx';
import { useSession } from '../session/Session.tsx';
import { loadHome, saveHome, type CachedItem } from './cache.ts';

export const HOME_INTERVAL_MS = 10_000;

export interface HomeItems {
  items: Array<ItemSummary | CachedItem>;
  archivedCount: number;
  /** Archived items, once Show archived has been pressed. */
  archived: ItemSummary[] | null;
  /** True while the list is the cached one (no successful poll yet): statuses are unknown. */
  fromCache: boolean;
  /** null until the first answer. */
  ok: boolean | null;
  error: unknown;
  showArchived: boolean;
  setShowArchived(v: boolean): void;
  /** A successful list answer has arrived (not just the cache). */
  live: boolean;
  /** Apply a change the host just made, until the next poll replaces it. */
  patch(fn: (list: ItemList) => ItemList): void;
  dropArchived(id: string): void;
}

export function useHomeItems(): HomeItems {
  const { api } = useSession();
  const { reportGoogle } = useConnectivity();
  const cached = useMemo(() => loadHome(), []);
  const [showArchived, setShowArchived] = useState(false);
  const showRef = useRef(false);
  showRef.current = showArchived;
  const poll = usePoller(async (signal) => {
    const list = await listItems(api, signal);
    const archived = showRef.current ? (await listItems(api, signal, true)).items : null;
    saveHome(list);
    // The Google banner follows /api/status; a failed status call is not a failed Home poll.
    try {
      reportGoogle(googleFromStatus(await api.status(signal)));
    } catch {
      // keep the last known Google state
    }
    return { list, archived };
  }, HOME_INTERVAL_MS);
  useReportPoll(poll);
  const [local, setLocal] = useState<{ list: ItemList; archived: ItemSummary[] | null } | null>(null);
  useEffect(() => {
    if (poll.data) setLocal({ list: poll.data.list, archived: poll.data.archived });
  }, [poll.data]);

  const live = local ?? null;
  return {
    items: live ? live.list.items : (cached?.items ?? []),
    archivedCount: live ? live.list.archivedCount : (cached?.archivedCount ?? 0),
    archived: live?.archived ?? null,
    fromCache: !live,
    ok: poll.ok,
    error: poll.error,
    live: !!live,
    showArchived,
    setShowArchived(v) {
      setShowArchived(v);
      if (!v) return;
      // Fetch at once; the poller keeps it fresh from then on.
      listItems(api, undefined, true)
        .then((r) => setLocal((cur) => (cur ? { list: cur.list, archived: r.items } : cur)))
        .catch(() => undefined);
    },
    dropArchived: (id) => setLocal((cur) => (cur ? { list: cur.list, archived: cur.archived?.filter((i) => i.id !== id) ?? null } : cur)),
    patch: (fn) => setLocal((cur) => (cur ? { list: fn(cur.list), archived: cur.archived } : cur)),
  };
}
