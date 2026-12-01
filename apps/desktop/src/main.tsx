import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/700.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { QrScreen } from './qr/QrScreen.tsx';
import { QR_PATH, qrPropsFromSearch } from './qr/route.ts';

// QR windows load /qr?kind=…&name=…&url=… (see src-tauri/src/display/spec.rs).
const qr = location.pathname === QR_PATH ? qrPropsFromSearch(location.search) : undefined;

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>{qr ? <QrScreen {...qr} /> : qr === null ? null : <App />}</StrictMode>,
  );
}
