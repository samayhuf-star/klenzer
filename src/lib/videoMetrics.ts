/** Videos >= 25 MB are flagged as Large Videos for review. */
export const LARGE_VIDEO_BYTES = 25 * 1e6;

/**
 * Conservative byte-size estimate for iCloud-optimized videos whose localUri is unavailable.
 * Prevents large videos on iCloud-enabled iPhones from silently reporting 0 bytes and vanishing.
 */
export function estimateVideoBytes(width: number, height: number, durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  const pixels = Math.max(0, width) * Math.max(0, height);
  let bytesPerSec = 900_000; // ~7.2 Mbps (720p/SD)
  if (pixels >= 3840 * 2160 * 0.75) bytesPerSec = 4_500_000; // ~36 Mbps (4K HEVC)
  else if (pixels >= 1920 * 1080 * 0.75) bytesPerSec = 1_800_000; // ~14.4 Mbps (1080p)
  return Math.round(durationSec * bytesPerSec);
}
