// Display diagnostics screen (`/dev/display`). Compiled in only with VITE_DIAGNOSTICS=1 (Test build);
// release builds never set it. It shows on screen what the owner cannot read in a terminal.
import { useEffect, useState } from 'react';
import { displayLog, displayMonitors, qrOpen, type MonitorInfo } from '../native/display.ts';
import { QrFullscreenChip } from '../qr/QrFullscreenChip.tsx';
import { classQr, eventQr } from '../qr/qr-fixtures.ts';
import './dev.css';

const LOG_LINES = 20;

function usePoll<T>(load: () => Promise<T>, ms: number, initial: T): [T, string | null] {
  const [value, setValue] = useState<T>(initial);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const tick = () =>
      load()
        .then((v) => live && (setValue(v), setError(null)))
        .catch((e: unknown) => live && setError(String(e)));
    void tick();
    const id = setInterval(tick, ms);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [load, ms]);
  return [value, error];
}

export default function DisplayDiagnostics() {
  const [monitors, monitorError] = usePoll<MonitorInfo[]>(displayMonitors, 2000, []);
  const [log, logError] = usePoll<string[]>(displayLog, 1000, []);
  const [openError, setOpenError] = useState<string | null>(null);

  const open = (req: typeof classQr | typeof eventQr) => {
    setOpenError(null);
    qrOpen(req).catch((e: unknown) => setOpenError(String(e)));
  };

  return (
    <main className="dev">
      <h1>Display diagnostics</h1>
      <p className="dev-note">Test build only. Release builds do not include this screen.</p>

      <section>
        <h2>Monitors</h2>
        {monitorError && <p className="dev-error">{monitorError}</p>}
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Position</th>
              <th>Size</th>
              <th>Scale</th>
            </tr>
          </thead>
          <tbody>
            {monitors.map((m, i) => (
              <tr key={`${m.name}-${i}`}>
                <td>{m.name}</td>
                <td>
                  {m.x}, {m.y}
                </td>
                <td>
                  {m.width} × {m.height}
                </td>
                <td>{m.scale}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>QR windows</h2>
        <div className="dev-row">
          <button type="button" onClick={() => open(classQr)}>
            Open class QR
          </button>
          <button type="button" onClick={() => open(eventQr)}>
            Open event QR
          </button>
        </div>
        <p className="dev-note">
          {classQr.url} · {eventQr.url}
        </p>
        {openError && <p className="dev-error">{openError}</p>}
        <QrFullscreenChip />
      </section>

      <section>
        <h2>Fullscreen log (last {LOG_LINES})</h2>
        {logError && <p className="dev-error">{logError}</p>}
        <ol className="dev-log">
          {log.slice(-LOG_LINES).map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      </section>

      <p>
        <a href="/">Back to the app</a>
      </p>
    </main>
  );
}
