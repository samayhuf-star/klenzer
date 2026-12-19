import type { Candidate, Hasher } from './dupPipeline';
import { dHashFromGray, grayFromRGBA } from './perceptualHash';

/**
 * Device hasher: downscale to a 32px-wide JPEG thumbnail natively, decode those few KB in JS, dHash it.
 * Returns null when the original is not on the device (iCloud-only) or decoding is unavailable;
 * callers then fall back to the metadata rule instead of failing the scan.
 */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = (() => {
  const t = new Uint8Array(128);
  for (let i = 0; i < B64.length; i++) t[B64.charCodeAt(i)] = i;
  return t;
})();

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)];
    const b = LOOKUP[clean.charCodeAt(i + 1)];
    const c = i + 2 < clean.length ? LOOKUP[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < clean.length ? LOOKUP[clean.charCodeAt(i + 3)] : 0;
    out[o++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) out[o++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, o);
}

export function makeThumbnailHasher(resolveUri: (c: Candidate) => Promise<string | null>): Hasher {
  return async (c) => {
    try {
      const uri = await resolveUri(c);
      if (!uri) return null;
      const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
      const jpeg = await import('jpeg-js');
      const thumb = await manipulateAsync(uri, [{ resize: { width: 32 } }], { format: SaveFormat.JPEG, compress: 0.5, base64: true });
      if (!thumb.base64) return null;
      const img = jpeg.decode(base64ToBytes(thumb.base64), { useTArray: true, formatAsRGBA: true });
      return dHashFromGray(grayFromRGBA(img.data, img.width, img.height), img.width, img.height);
    } catch {
      return null;
    }
  };
}
