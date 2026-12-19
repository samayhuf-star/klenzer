import AsyncStorage from '@react-native-async-storage/async-storage';
import { reclaimableBytes } from './reclaim';
import { dupExtraCount, ScanResult } from './scanner';

/** Last scan's headline numbers, so Home can paint real counts instantly on the next open while a fresh scan streams in. */
export const SCAN_SUMMARY_KEY = 'klenzer.scanSummary.v1';

export type ScanSummary = {
  scannedAt: number;
  photoCount: number;
  videoCount: number;
  duplicatePhotos: number;
  largeVideos: number;
  screenshots: number;
  reclaimBytes: number;
};

export function summarize(r: ScanResult): ScanSummary {
  return {
    scannedAt: r.scannedAt,
    photoCount: r.photoCount,
    videoCount: r.videoCount,
    duplicatePhotos: dupExtraCount(r.duplicates),
    largeVideos: r.largeVideos.length,
    screenshots: r.screenshots.length,
    reclaimBytes: reclaimableBytes(r),
  };
}

export function parseSummary(raw: string | null | undefined): ScanSummary | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ScanSummary>;
    const nums = ['scannedAt', 'photoCount', 'videoCount', 'duplicatePhotos', 'largeVideos', 'screenshots', 'reclaimBytes'] as const;
    if (nums.every((k) => typeof v[k] === 'number' && Number.isFinite(v[k]))) return v as ScanSummary;
  } catch {}
  return null;
}

export async function loadSummary(): Promise<ScanSummary | null> {
  try {
    return parseSummary(await AsyncStorage.getItem(SCAN_SUMMARY_KEY));
  } catch {
    return null;
  }
}

export async function saveSummary(r: ScanResult): Promise<void> {
  try {
    await AsyncStorage.setItem(SCAN_SUMMARY_KEY, JSON.stringify(summarize(r)));
  } catch {}
}
