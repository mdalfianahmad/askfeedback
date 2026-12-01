import { parseItemPath, type ItemKind } from '@askfeedback/shared';
import { useCallback, useEffect, useState } from 'react';
import { getItem, type PublicItem } from './lib/api.ts';
import { ClassPage } from './screens/ClassPage.tsx';
import { EventPage } from './screens/EventPage.tsx';
import { BadCode, CantReach, Loading } from './screens/Notices.tsx';

type Load = { s: 'loading' } | { s: 'unreachable'; technical: string } | { s: 'invalid' } | { s: 'ready'; item: PublicItem };

const prefix = (kind: ItemKind) => (kind === 'class' ? 'c' : 'f');

/** SC-1 paths: /c/<code> and /f/<code>; the relay says which kind a code really is (US-063-AC2). */
export function App({ path }: { path: string }) {
  const target = parseItemPath(path);
  const code = target?.code ?? '';
  const [load, setLoad] = useState<Load>(target ? { s: 'loading' } : { s: 'invalid' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!code) return;
    let live = true;
    void getItem(code).then((res) => {
      if (!live) return;
      if (res.ok) {
        // US-063-AC2: a class code under /f/ (or the reverse) swaps the address, without adding a history entry.
        const want = `/${prefix(res.data.kind)}/${code}`;
        if (window.location.pathname !== want) window.history.replaceState(null, '', `${want}${window.location.search}${window.location.hash}`);
        setLoad({ s: 'ready', item: res.data });
      } else if (res.reason === 'http' && res.status === 404) {
        setLoad({ s: 'invalid' });
      } else {
        // US-062-AC1: network, 10 s timeout or any other failure of the lookup.
        setLoad({ s: 'unreachable', technical: res.reason === 'http' ? `Error: server returned ${res.status}` : `Error: no response from ${window.location.host}` });
      }
    });
    return () => {
      live = false;
    };
  }, [code, attempt]);

  const item = load.s === 'ready' ? load.item : null;
  useEffect(() => {
    document.title = item ? (item.kind === 'class' ? `Class Q&A, ${item.name}` : `Event feedback, ${item.form?.title ?? item.name}`) : 'Ask & Feedback';
  }, [item]);

  const retry = useCallback(() => {
    setLoad({ s: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (load.s === 'invalid') return <BadCode />;
  if (load.s === 'unreachable') return <CantReach kind={target?.kind ?? 'none'} code={code} technical={load.technical} onRetry={retry} />;
  if (load.s === 'loading') return <Loading kind={target?.kind ?? 'none'} code={code} />;
  return load.item.kind === 'class' ? (
    <ClassPage key={code} item={load.item} code={code} />
  ) : (
    <EventPage key={code} item={load.item} code={code} onReload={retry} />
  );
}
