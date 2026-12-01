// Class screen (S8), builder and event live (S9) arrive later. The route exists now.
import type { ItemRoute } from '../router.ts';
import { useSession } from '../session/Session.tsx';

const TITLES: Record<ItemRoute['name'], string> = { class: 'Class', builder: 'Event builder', event: 'Event' };

export function Placeholder({ route }: { route: ItemRoute }) {
  const { navigate } = useSession();
  return (
    <div className="page">
      <div className="page-inner">
        <button type="button" className="link-btn" onClick={() => navigate({ name: 'home' })}>
          Back to home
        </button>
        <h1 className="serif-title">{TITLES[route.name]}</h1>
      </div>
    </div>
  );
}
