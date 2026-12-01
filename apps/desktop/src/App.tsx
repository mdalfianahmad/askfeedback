import { useEffect, useState } from 'react';
import { appVersion } from './native/app.ts';

// Placeholder screen. Feature screens (Connect, Home, Live) arrive in later sessions.
export function App() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    appVersion()
      .then((v) => live && setVersion(v))
      .catch(() => live && setVersion(null));
    return () => {
      live = false;
    };
  }, []);

  return (
    <main className="placeholder">
      <h1>Ask &amp; Feedback</h1>
      <p className="lede">Your classes and events will appear here.</p>
      <p className="version" data-testid="app-version">
        {version ? `Version ${version}` : ' '}
      </p>
    </main>
  );
}
