import type { PublicItem } from '../lib/api.ts';
import { Shell } from '../ui.tsx';

// Stub until US-056: shows the shell and the form title only.
export function EventPage({ item, code }: { item: PublicItem; code: string; onReload: () => void }) {
  return (
    <Shell bar="Event feedback" kind="event" code={code}>
      <h1 className="h1 ok small">{item.form?.title ?? item.name}</h1>
    </Shell>
  );
}
