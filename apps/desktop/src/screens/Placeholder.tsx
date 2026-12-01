// Class screen (S8), builder and event live (S9) arrive later. The route exists now, with S7's ItemHeader on it.
import { ItemHeader } from '../items/ItemHeader.tsx';
import { useItem } from '../items/useItem.ts';
import type { ItemRoute } from '../router.ts';

const TITLES: Record<ItemRoute['name'], string> = { class: 'Class', builder: 'Event builder', event: 'Event' };

export function Placeholder({ route }: { route: ItemRoute }) {
  const { item, name, update } = useItem(route.itemId);
  return (
    <div className="page">
      <div className="page-inner">
        <ItemHeader item={item} title={name} onRenamed={update} />
        <p className="muted" data-testid="screen-name">
          {TITLES[route.name]}
        </p>
      </div>
    </div>
  );
}
