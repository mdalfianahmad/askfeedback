// App shell: session (key in memory, global 401) and the screen router.
import { Connect } from './screens/Connect.tsx';
import { Home } from './screens/Home.tsx';
import { Placeholder } from './screens/Placeholder.tsx';
import { Settings } from './screens/Settings.tsx';
import { SessionProvider, useSession } from './session/Session.tsx';

function Screen() {
  const { route } = useSession();
  switch (route.name) {
    case 'loading':
      return <div className="page" aria-busy="true" />;
    case 'connect':
      return <Connect />;
    case 'home':
      return <Home />;
    case 'settings':
      return <Settings />;
    case 'class':
    case 'builder':
    case 'event':
      return <Placeholder route={route} />;
  }
}

export function App() {
  return (
    <SessionProvider>
      <Screen />
    </SessionProvider>
  );
}
