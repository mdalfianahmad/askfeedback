// The QR code as inline SVG (US-034-AC2): error correction M, 4-module quiet zone, black on white.
import { create } from 'qrcode';
import { useMemo } from 'react';

export interface QrCodeProps {
  value: string;
  /** Accessible label, e.g. "QR code for Contracts 101, Tuesday evening". */
  label: string;
  className?: string;
}

const QUIET_ZONE = 4;

/** One `M x y h w v1 h-w z` run per horizontal stretch of dark modules. */
function modulePath(value: string): { size: number; d: string } | null {
  if (!value) return null;
  const qr = create(value, { errorCorrectionLevel: 'M' });
  const { size, data } = qr.modules;
  const runs: string[] = [];
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!data[y * size + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < size && data[y * size + x]) x++;
      const w = x - start;
      runs.push(`M${start} ${y}h${w}v1h-${w}z`);
    }
  }
  return { size, d: runs.join('') };
}

export function QrCode({ value, label, className }: QrCodeProps) {
  const model = useMemo(() => modulePath(value), [value]);
  if (!model) return null;
  const full = model.size + 2 * QUIET_ZONE;
  return (
    <svg
      className={className}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${full} ${full}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={full} height={full} fill="#fff" />
      <path d={model.d} fill="#000" />
    </svg>
  );
}
