import AsyncStorage from '@react-native-async-storage/async-storage';
import { sumFull } from './itemBytes';
import { cloudOnlyBytes, reclaimableBytes } from './reclaim';
import { parseSummary, SCAN_SUMMARY_KEY, ScanSummary } from './scanCacheCore';
import { dupExtraCount, dupExtras, ScanResult } from './scanner';

export { parseSummary, SCAN_SUMMARY_KEY };
export type { ScanSummary };

export function summarize(r: ScanResult, duplicateContacts?: number | null): ScanSummary {
  return {
    scannedAt: r.scannedAt,
    photoCount: r.photoCount,
    videoCount: r.videoCount,
    duplicatePhotos: dupExtraCount(r.duplicates),
    largeVideos: r.largeVideos.length,
    screenshots: r.screenshots.length,
    reclaimBytes: reclaimableBytes(r),
    largeVideoBytes: sumFull(r.largeVideos),
    duplicateBytes: sumFull(r.duplicates.flatMap(dupExtras)),
    screenshotBytes: sumFull(r.screenshots),
    cloudBytes: cloudOnlyBytes(r),
    ...(duplicateContacts !== undefined ? { duplicateContacts } : {}),
  };
}

export async function loadSummary(): Promise<ScanSummary | null> {
  try {
    return parseSummary(await AsyncStorage.getItem(SCAN_SUMMARY_KEY));
  } catch {
    return null;
  }
}

export async function saveSummary(r: ScanResult, duplicateContacts?: number | null): Promise<void> {
  try {
    await AsyncStorage.setItem(SCAN_SUMMARY_KEY, JSON.stringify(summarize(r, duplicateContacts)));
  } catch {}
}

export async function saveSummaryDirect(summary: ScanSummary): Promise<void> {
  try {
    await AsyncStorage.setItem(SCAN_SUMMARY_KEY, JSON.stringify(summary));
  } catch {}
}
