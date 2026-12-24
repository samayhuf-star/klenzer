import { Platform } from 'react-native';

export type PairedVideoSize = { id: string; videoBytes: number };

export type ConvertResult = {
  convertedIds: string[];
  createdIds: string[];
  skippedIds: string[];
  pendingIds: string[];
  videoBytesSaved: number;
};

type NativeAPI = {
  pairedVideoSizes: (ids: string[]) => Promise<PairedVideoSize[]>;
  assetSizes?: (ids: string[]) => Promise<{ id: string; bytes: number }[]>;
  convertToStills: (ids: string[]) => Promise<ConvertResult>;
  scanThumb?: (id: string, targetPx: number, timeoutMs: number) => Promise<string | null>;
  scanAnalyze?: (id: string, targetPx: number, timeoutMs: number) => Promise<{ ok: boolean; dhash?: string; blur?: number; chash?: string } | null>;
  scanOrigin?: (
    id: string,
    needles: number[][],
    headBytes: number,
    wantText: boolean,
    timeoutMs: number,
  ) => Promise<{ ok: boolean; hasCamera?: boolean; hits?: number[]; textRatio?: number; textLines?: number } | null>;
  beginShortBackgroundTask?: () => void;
  endShortBackgroundTask?: () => void;
};

const loadNative = (): NativeAPI | null => {
  if (Platform.OS !== 'ios') return null;
  try {
    // Optional so Android and tests do not throw if the module is not linked.
    const { requireOptionalNativeModule } = require('expo') as {
      requireOptionalNativeModule: (name: string) => NativeAPI | null;
    };
    return requireOptionalNativeModule('LivePhotoConvert');
  } catch {
    return null;
  }
};

const Native = loadNative();

export const isConvertSupported = Platform.OS === 'ios' && Native != null;

export async function pairedVideoSizes(ids: string[]): Promise<PairedVideoSize[]> {
  if (!ids.length) return [];
  if (!Native) return ids.map((id) => ({ id, videoBytes: 0 }));
  return Native.pairedVideoSizes(ids);
}

/** Full size of each item from Photos' records, iCloud originals included. Never downloads. Empty if unavailable. */
export async function assetSizes(ids: string[]): Promise<{ id: string; bytes: number }[]> {
  if (!ids.length || !Native?.assetSizes) return [];
  try {
    return await Native.assetSizes(ids);
  } catch {
    return [];
  }
}

export async function convertToStills(ids: string[]): Promise<ConvertResult> {
  if (!Native) {
    throw new Error('Convert to still is available on iPhone.');
  }
  return Native.convertToStills(ids);
}

/** Small scan thumbnail from Photos, iCloud allowed. Temp JPEG file URI, or null if unavailable. */
export async function scanThumb(id: string, targetPx: number, timeoutMs: number): Promise<string | null> {
  if (!Native?.scanThumb) return null;
  try {
    return (await Native.scanThumb(id, targetPx, timeoutMs)) ?? null;
  } catch {
    return null;
  }
}

/** True when this build can hash and blur-check photos natively from a small Photos thumbnail. */
export const isScanAnalyzeSupported = Platform.OS === 'ios' && typeof Native?.scanAnalyze === 'function';

/**
 * dHash and blur for one photo, computed natively from a small Photos thumbnail (iCloud allowed,
 * never the full-size original). Null on failure or timeout so the scan skips the photo.
 */
export async function scanAnalyze(id: string, targetPx: number, timeoutMs: number): Promise<{ dhash: string; blur: number; chash: string | null } | null> {
  if (!Native?.scanAnalyze) return null;
  try {
    const r = await Native.scanAnalyze(id, targetPx, timeoutMs);
    if (!r || !r.ok || typeof r.dhash !== 'string' || r.dhash.length !== 16 || typeof r.blur !== 'number' || !Number.isFinite(r.blur)) return null;
    return { dhash: r.dhash, blur: r.blur, chash: typeof r.chash === 'string' && r.chash.length === 27 ? r.chash : null };
  } catch {
    return null;
  }
}

/** True when this build can read a photo's camera details, AI labels and text cover natively. */
export const isScanOriginSupported = Platform.OS === 'ios' && typeof Native?.scanOrigin === 'function';

export type ScanOriginNative = { hasCamera: boolean; hits: number[]; textRatio: number | null; textLines: number | null };

/**
 * What one photo's original file says about where it came from. Read on-device; never downloaded from
 * iCloud. `needles` are byte patterns; `hits` holds the indexes of the ones found in the file header.
 * Null on failure or timeout so the scan skips the photo.
 */
export async function scanOrigin(
  id: string,
  needles: number[][],
  headBytes: number,
  wantText: boolean,
  timeoutMs: number,
): Promise<ScanOriginNative | null> {
  if (!Native?.scanOrigin) return null;
  try {
    const r = await Native.scanOrigin(id, needles, headBytes, wantText, timeoutMs);
    if (!r || !r.ok) return null;
    return {
      hasCamera: !!r.hasCamera,
      hits: Array.isArray(r.hits) ? r.hits.filter((n) => Number.isInteger(n)) : [],
      textRatio: typeof r.textRatio === 'number' && Number.isFinite(r.textRatio) ? r.textRatio : null,
      textLines: typeof r.textLines === 'number' && Number.isFinite(r.textLines) ? r.textLines : null,
    };
  } catch {
    return null;
  }
}

/** Ask iOS for a short remaining-time window. No-op on Android, web, or if unlinked. */
export function beginShortBackgroundTask(): void {
  try {
    Native?.beginShortBackgroundTask?.();
  } catch {}
}

export function endShortBackgroundTask(): void {
  try {
    Native?.endShortBackgroundTask?.();
  } catch {}
}
