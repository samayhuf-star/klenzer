/**
 * Difference hash (dHash) for perceptual duplicate checks. Pure and dependency free.
 * A photo is reduced to a 9x8 grayscale grid; each bit says whether a pixel is brighter than its right neighbour.
 * Copies, re-saves and light recompression keep the hash within a few bits; different photos land far apart.
 */
const HASH_W = 9;
const HASH_H = 8;

/** Box-downsample a grayscale buffer to 9x8 and emit a 64-bit hash as 16 hex chars. */
export function dHashFromGray(gray: ArrayLike<number>, w: number, h: number): string {
  const cells = new Float64Array(HASH_W * HASH_H);
  for (let cy = 0; cy < HASH_H; cy++) {
    const y0 = Math.floor((cy * h) / HASH_H);
    const y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * h) / HASH_H));
    for (let cx = 0; cx < HASH_W; cx++) {
      const x0 = Math.floor((cx * w) / HASH_W);
      const x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * w) / HASH_W));
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          sum += gray[y * w + x];
          n++;
        }
      cells[cy * HASH_W + cx] = n ? sum / n : 0;
    }
  }
  let hex = '';
  for (let cy = 0; cy < HASH_H; cy++) {
    let byte = 0;
    for (let cx = 0; cx < HASH_W - 1; cx++) byte = (byte << 1) | (cells[cy * HASH_W + cx] > cells[cy * HASH_W + cx + 1] ? 1 : 0);
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

/** RGBA pixels (as decoded from a JPEG) to luma. */
export function grayFromRGBA(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const g = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (rgba[p] * 299 + rgba[p + 1] * 587 + rgba[p + 2] * 114) / 1000;
  return g;
}

const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

/** Number of differing bits between two equal-length hex hashes. */
export function hamming(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) d += POP[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return d;
}

/** Two photos count as the same picture at or below this many differing bits (of 64). */
export const HASH_MATCH_BITS = 4;
