// The item behind an item screen: GET /api/items/:id every 10 s. A 404 means it was deleted on another
// computer (US-018-AC4): go Home with the message. Offline, the cached name stands in (US-079-AC3).
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../api/client.ts';
import { usePoller } from '../api/usePoller.ts';
import { DELETED_ELSEWHERE, homeNotice } from '../home/homeNotice.ts';
import { loadHome } from '../home/cache.ts';
import { useReportPoll } from '../banners/Connectivity.tsx';
import { qrClose } from '../native/qrSession.ts';
import { useSession } from '../session/Session.tsx';
import { getItem } from './itemsApi.ts';
import type { ItemSummary } from './types.ts';

export const ITEM_INTERVAL_MS = 10_000;

export function useItem(itemId: string) {
  const { api, navigate } = useSession();
  const cachedName = useMemo(() => loadHome()?.items.find((i) => i.id === itemId)?.name ?? null, [itemId]);
  const poll = usePoller((signal) => getItem(api, itemId, signal), ITEM_INTERVAL_MS);
  useReportPoll(poll);
  // A change this computer just made, shown until the next poll answer replaces it.
  const [local, setLocal] = useState<{ base: ItemSummary | undefined; item: ItemSummary } | null>(null);
  const notFound = poll.error instanceof ApiError && poll.error.status === 404;
  useEffect(() => {
    if (!notFound) return;
    qrClose(itemId).catch(() => {});
    homeNotice.set(DELETED_ELSEWHERE);
    navigate({ name: 'home' });
  }, [notFound, navigate, itemId]);
  const item: ItemSummary | undefined = local && local.base === poll.data ? local.item : poll.data;
  return {
    item,
    name: item?.name ?? cachedName,
    ok: poll.ok,
    fromCache: !item,
    update: (next: ItemSummary) => setLocal({ base: poll.data, item: next }),
  };
}
