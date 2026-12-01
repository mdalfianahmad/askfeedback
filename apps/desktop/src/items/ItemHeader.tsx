// Header of every item screen: back link, title (and, from slice 3, rename and the More menu).
import { useSession } from '../session/Session.tsx';

export function ItemHeader({ title }: { title: string | null }) {
  const { navigate } = useSession();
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
      <h1 className="serif-title">{title ?? ' '}</h1>
    </header>
  );
}
