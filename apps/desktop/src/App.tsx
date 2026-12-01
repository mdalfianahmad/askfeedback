// App shell: session (key in memory, global 401) and the screen router.
import { Connect } from './screens/Connect.tsx';
import { Home } from './home/Home.tsx';
import { ClassScreen } from './class/ClassScreen.tsx';
import { EventBuilder } from './event/EventBuilder.tsx';
import { EventLive } from './event/EventLive.tsx';
import { Settings } from './screens/Settings.tsx';
import { ConnectivityProvider, StatusBanners } from './banners/Connectivity.tsx';
import { SessionKeeper } from './session/SessionKeeper.tsx';
import { SessionProvider, useSession } from './session/Session.tsx';
import { UpdateProvider } from './update/UpdateProvider.tsx';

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
      return <ClassScreen itemId={route.itemId} />;
    case 'builder':
      return <EventBuilder itemId={route.itemId} />;
    case 'event':
      return <EventLive itemId={route.itemId} />;
  }
}

/** US-077/US-078: the banners sit above every screen that has a key. */
function Banners() {
  const { route } = useSession();
  return route.name === 'loading' || route.name === 'connect' ? null : <StatusBanners />;
}

export function App() {
  return (
    <SessionProvider>
      {/* US-082: checks for updates at launch and every 6 hours, whatever the screen. */}
      <UpdateProvider>
        <ConnectivityProvider>
          <SessionKeeper />
          <Banners />
          <Screen />
        </ConnectivityProvider>
      </UpdateProvider>
    </SessionProvider>
  );
}
