// Test-only helpers: read the rendered QR SVG back into a module matrix and decode it.
import jsQR from 'jsqr';

export interface Matrix {
  size: number;
  quiet: number;
  dark: boolean[][];
}

/** Parses the rendered SVG: viewBox gives the quiet zone, the path's `M x y h w v1 h-w z` runs give dark modules. */
export function svgToMatrix(svg: SVGSVGElement): Matrix {
  const [minX = NaN, minY = NaN, w = NaN, h = NaN] = (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
  if (minX !== minY || w !== h) throw new Error(`unexpected viewBox ${svg.getAttribute('viewBox')}`);
  const quiet = -minX;
  const size = w - 2 * quiet;
  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const d = svg.querySelector('path')?.getAttribute('d') ?? '';
  for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const [x, y, run] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const row = dark[y];
    if (!row) throw new Error(`module row ${y} outside the code`);
    for (let i = 0; i < run; i++) row[x + i] = true;
  }
  return { size, quiet, dark };
}

/** Draws the matrix with its quiet zone, `scale` px per module, and decodes it with jsQR. */
export function decode(m: Matrix, scale = 4): string | null {
  const side = (m.size + 2 * m.quiet) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let r = 0; r < m.size; r++)
    for (let c = 0; c < m.size; c++) {
      if (!m.dark[r]?.[c]) continue;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          const i = (((r + m.quiet) * scale + dy) * side + (c + m.quiet) * scale + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }
  return jsQR(data, side, side)?.data ?? null;
}

/** Error correction level from the format bits next to the top-left finder pattern. */
export function errorCorrectionLevel(m: Matrix): 'L' | 'M' | 'Q' | 'H' {
  let bits = 0;
  for (let i = 0; i < 15; i++) {
    const [row, col] = i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i];
    if (m.dark[row]?.[col]) bits |= 1 << i;
  }
  const data = (bits ^ 0x5412) >> 10;
  const level = (['M', 'L', 'H', 'Q'] as const)[data >> 3];
  if (!level) throw new Error(`bad format bits ${bits}`);
  return level;
}
