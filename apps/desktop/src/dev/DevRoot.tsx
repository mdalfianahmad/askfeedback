// Root for diagnostics builds only (VITE_DIAGNOSTICS=1): the app plus a way into /dev/display.
import { App } from '../App.tsx';
import DisplayDiagnostics from './DisplayDiagnostics.tsx';
import './dev.css';

export const DIAGNOSTICS_PATH = '/dev/display';

export default function DevRoot() {
  if (location.pathname === DIAGNOSTICS_PATH) return <DisplayDiagnostics />;
  return (
    <>
      <App />
      <a className="dev-link" href={DIAGNOSTICS_PATH}>
        Display diagnostics
      </a>
    </>
  );
}
