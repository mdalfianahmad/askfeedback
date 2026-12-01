import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QrWindowView } from './QrWindowView.tsx';
import { classQr, eventQr } from './qr-fixtures.ts';
import { decode, svgToMatrix } from './qr-test-helpers.ts';

afterEach(cleanup);

const HINT = 'Shows on your extended display. If none is found, it fills this screen.';
const before = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('US-033 QR window view (B3, B7)', () => {
  it('US-033-AC3: class: headline above the white QR tile; name, URL without https://, Fullscreen and hint below', () => {
    const url = 'https://ask.example.org/c/MN4K7Q';
    const { container } = render(<QrWindowView kind="class" name={classQr.name} url={url} onFullscreen={() => {}} />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Scan to ask your questions' });
    const tile = container.querySelector('.qr-tile');
    const svg = tile?.querySelector('svg') as SVGSVGElement;
    expect(decode(svgToMatrix(svg))).toBe(url);
    const name = screen.getByText('Contracts 101, Tuesday evening');
    const shown = screen.getByText('ask.example.org/c/MN4K7Q');
    const button = screen.getByRole('button', { name: 'Fullscreen' });
    const hint = screen.getByText(HINT);
    expect(tile).toBeTruthy();
    expect(before(h1, tile as Node) && before(tile as Node, name) && before(name, shown)).toBe(true);
    expect(before(shown, button) && before(button, hint)).toBe(true);
    expect(container.textContent).not.toContain('https://');
    expect(container.textContent).not.toMatch(/Preview:/);
  });

  it('US-033-AC3: event: "Scan to share your feedback" and the /f/ URL', () => {
    const url = 'https://ask.example.org/f/RT8W3H';
    render(<QrWindowView kind="event" name={eventQr.name} url={url} onFullscreen={() => {}} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Scan to share your feedback' })).toBeTruthy();
    expect(screen.getByText('Annual Community Dinner')).toBeTruthy();
    expect(screen.getByText('ask.example.org/f/RT8W3H')).toBeTruthy();
    expect(screen.queryByText('Scan to ask your questions')).toBeNull();
  });

  it('US-033-AC3: a local relay URL is shown without its scheme too', () => {
    render(<QrWindowView kind="class" name={classQr.name} url={classQr.url} onFullscreen={() => {}} />);
    expect(screen.getByText('localhost:8787/c/MN4K7Q')).toBeTruthy();
  });

  it('US-033-AC3: the Fullscreen button asks for fullscreen', () => {
    const onFullscreen = vi.fn();
    render(<QrWindowView kind="class" name={classQr.name} url={classQr.url} onFullscreen={onFullscreen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen' }));
    expect(onFullscreen).toHaveBeenCalledTimes(1);
  });

  it('US-035-AC5: after every strategy failed it says what to do and lists the strategies tried', () => {
    render(
      <QrWindowView kind="class" name={classQr.name} url={classQr.url} onFullscreen={() => {}} failedTried={['a', 'b', 'c']} />,
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(
      "Couldn't go fullscreen on this display. Drag this window to the display and maximise it.",
    );
    expect(alert.textContent).toContain('Tried: a (fullscreen on display), b (simple fullscreen), c (borderless cover).');
  });

  it('US-035-AC5: no failure message before a failure', () => {
    render(<QrWindowView kind="class" name={classQr.name} url={classQr.url} onFullscreen={() => {}} failedTried={null} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(HINT)).toBeTruthy();
  });
});
