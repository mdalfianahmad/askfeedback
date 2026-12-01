import type { PublicItem } from '../lib/api.ts';
import { Shell } from '../ui.tsx';

// Stub until US-051: shows the shell and the class name only.
export function ClassPage({ item, code }: { item: PublicItem; code: string }) {
  return (
    <Shell bar="Class Q&A" kind="class" code={code}>
      <h1 className="h1 ok small">{item.name}</h1>
    </Shell>
  );
}
