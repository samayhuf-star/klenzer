import { dupReclaimable, ScanResult, sum } from './scanner';

/** Bytes a finished scan could free if the person later confirms every suggested item. */
export function reclaimableBytes(result: ScanResult | null): number {
  if (!result) return 0;
  return dupReclaimable(result.duplicates) + sum(result.screenshots) + sum(result.largeVideos) + sum(result.livePhotos);
}
