import { CLASS_CODE, EVENT_CODE } from '../../../../fixtures/index.ts';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { QrCode } from './QrCode.tsx';
import { decode, errorCorrectionLevel, svgToMatrix } from './qr-test-helpers.ts';

afterEach(cleanup);

function renderSvg(value: string): SVGSVGElement {
  const { container } = render(<QrCode value={value} label="QR code" />);
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('no svg rendered');
  return svg;
}

const bases = ['https://ask.example.org', 'http://localhost:8787'];

describe('US-034 QR content is permanent', () => {
  it.each(bases)('US-034-AC1: the class fixture decodes to exactly <publicBaseUrl>/c/MN4K7Q (%s)', (base) => {
    expect(decode(svgToMatrix(renderSvg(`${base}/c/${CLASS_CODE}`)))).toBe(`${base}/c/MN4K7Q`);
  });

  it.each(bases)('US-034-AC1: the event fixture decodes to exactly <publicBaseUrl>/f/RT8W3H (%s)', (base) => {
    expect(decode(svgToMatrix(renderSvg(`${base}/f/${EVENT_CODE}`)))).toBe(`${base}/f/RT8W3H`);
  });

  it('US-034-AC1: a long public base URL still decodes exactly', () => {
    const url = `https://feedback-relay.some-long-subdomain.workers.dev/c/${CLASS_CODE}`;
    expect(decode(svgToMatrix(renderSvg(url)))).toBe(url);
  });

  it('US-034-AC2: error correction M, read from the rendered format bits', () => {
    for (const v of [`https://ask.example.org/c/${CLASS_CODE}`, `http://localhost:8787/f/${EVENT_CODE}`]) {
      expect(errorCorrectionLevel(svgToMatrix(renderSvg(v)))).toBe('M');
    }
  });

  it('US-034-AC2: a 4-module quiet zone, black modules on a white background', () => {
    const svg = renderSvg(`https://ask.example.org/c/${CLASS_CODE}`);
    const m = svgToMatrix(svg);
    expect(m.quiet).toBe(4);
    // version 3 for this URL at level M: 29 modules, as on boards B3/B4
    expect(m.size).toBe(29);
    expect(svg.getAttribute('viewBox')).toBe('-4 -4 37 37');
    const bg = svg.querySelector('rect');
    expect(bg?.getAttribute('fill')).toBe('#fff');
    expect([bg?.getAttribute('x'), bg?.getAttribute('y'), bg?.getAttribute('width')]).toEqual(['-4', '-4', '37']);
    expect(svg.querySelector('path')?.getAttribute('fill')).toBe('#000');
    expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    // finder pattern corners are dark, the quiet zone has no modules
    expect(m.dark[0]?.[0] && m.dark[0]?.[28] && m.dark[28]?.[0]).toBe(true);
    const d = svg.querySelector('path')?.getAttribute('d') ?? '';
    expect(d).not.toMatch(/M-/);
  });

  it('US-034-AC2: the code is labelled for screen readers', () => {
    const { container } = render(<QrCode value="https://ask.example.org/c/MN4K7Q" label="QR code for Contracts 101" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('QR code for Contracts 101');
  });

  it('US-034-AC2: an empty value renders no code rather than throwing', () => {
    const { container } = render(<QrCode value="" label="QR code" />);
    expect(container.querySelector('svg')).toBeNull();
  });
});
