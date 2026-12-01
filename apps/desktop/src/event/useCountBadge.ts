// US-048-AC2/AC4: the "+N" badge. A rise of N between two polls of the same sitting shows it for 1.2 seconds;
// the first load, a new sitting and a fall show nothing. With reduced motion it appears without movement.
import { useEffect, useRef, useState } from 'react';

export const BADGE_MS = 1200;
const REDUCED = '(prefers-reduced-motion: reduce)';

export function useReducedMotion(): boolean {
  const query = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED) : null);
  const [reduced, setReduced] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const mq = query();
    if (!mq) return;
    setReduced(mq.matches);
    const on = (e: { matches: boolean }) => setReduced(e.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

export function useCountBadge(loaded: boolean, sittingId: string | null, count: number): number | null {
  const base = useRef<{ id: string | null; n: number } | null>(null);
  const [badge, setBadge] = useState<{ n: number; at: number } | null>(null);

  useEffect(() => {
    if (!loaded) return;
    const before = base.current;
    base.current = { id: sittingId, n: count };
    if (!before || before.id !== sittingId || count <= before.n) return;
    setBadge({ n: count - before.n, at: Date.now() });
  }, [loaded, sittingId, count]);

  useEffect(() => {
    if (!badge) return;
    const t = setTimeout(() => setBadge(null), BADGE_MS);
    return () => clearTimeout(t);
  }, [badge]);

  return badge?.n ?? null;
}
