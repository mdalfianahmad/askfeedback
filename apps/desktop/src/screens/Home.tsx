// B1 Home header. The list, New and banners arrive in S7.
import { useEffect, useState } from 'react';
import { appVersion } from '../native/app.ts';
import { useSession } from '../session/Session.tsx';

export function GearIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export function Home() {
  const { navigate } = useSession();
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
    <div className="page">
      <div className="page-inner">
        <div className="home-head">
          <div className="title-block">
            <div className="eyebrow-wide">Ask &amp; Feedback</div>
            <h1 className="serif-title big">
              Your classes and <em>events</em>
            </h1>
          </div>
          <button type="button" className="icon-btn" aria-label="Settings" onClick={() => navigate({ name: 'settings' })}>
            <GearIcon />
          </button>
        </div>
        <p className="muted">Your classes and events will appear here.</p>
        <p className="version muted small" data-testid="app-version">
          {version ? `Version ${version}` : ' '}
        </p>
      </div>
    </div>
  );
}
