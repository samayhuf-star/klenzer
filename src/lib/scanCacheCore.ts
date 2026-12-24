export const SCAN_SUMMARY_KEY = 'klenzer.scanSummary.v1';

export type ScanSummary = {
  scannedAt: number;
  photoCount: number;
  videoCount: number;
  duplicatePhotos: number;
  largeVideos: number;
  screenshots: number;
  reclaimBytes: number;
  largeVideoBytes?: number;
  duplicateBytes?: number;
  screenshotBytes?: number;
  cloudBytes?: number;
  duplicateContacts?: number | null;
};

export function parseSummary(raw: string | null | undefined): ScanSummary | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ScanSummary>;
    const nums = ['scannedAt', 'photoCount', 'videoCount', 'duplicatePhotos', 'largeVideos', 'screenshots', 'reclaimBytes'] as const;
    if (nums.every((k) => typeof v[k] === 'number' && Number.isFinite(v[k]))) {
      return {
        ...(v as ScanSummary),
        largeVideoBytes: typeof v.largeVideoBytes === 'number' && Number.isFinite(v.largeVideoBytes) ? v.largeVideoBytes : 0,
        duplicateContacts:
          typeof v.duplicateContacts === 'number' && Number.isFinite(v.duplicateContacts)
            ? v.duplicateContacts
            : v.duplicateContacts === null
              ? null
              : undefined,
      };
    }
  } catch {}
  return null;
}
