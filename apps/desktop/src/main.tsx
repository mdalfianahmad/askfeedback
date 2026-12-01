import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/700.css';
import './styles.css';
import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { QrScreen } from './qr/QrScreen.tsx';
import { QR_PATH, qrPropsFromSearch } from './qr/route.ts';

// Diagnostics builds only (VITE_DIAGNOSTICS=1, Test build): the branch and its chunk are dropped otherwise.
const DevRoot = import.meta.env.VITE_DIAGNOSTICS === '1' ? lazy(() => import('./dev/DevRoot.tsx')) : null;

// QR windows load /qr?kind=…&name=…&url=… (see src-tauri/src/display/spec.rs).
const qr = location.pathname === QR_PATH ? qrPropsFromSearch(location.search) : undefined;

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      {qr ? (
        <QrScreen {...qr} />
      ) : qr === null ? null : DevRoot ? (
        <Suspense fallback={null}>
          <DevRoot />
        </Suspense>
      ) : (
        <App />
      )}
    </StrictMode>,
  );
}
