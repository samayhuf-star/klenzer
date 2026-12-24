import { uniqueById } from './itemBytes';
import { dupExtras, ScanResult, sum } from './scanner';

const suggested = (r: ScanResult) => uniqueById([...r.duplicates.flatMap(dupExtras), ...r.screenshots, ...r.largeVideos, ...r.livePhotos]);

/** Bytes on this device a finished scan could free if the person later confirms every suggested item. */
export function reclaimableBytes(result: ScanResult | null): number {
  return result ? sum(suggested(result)) : 0;
}

/** Bytes of suggested items whose originals are only in iCloud. */
export function cloudOnlyBytes(result: ScanResult | null): number {
  return result ? suggested(result).reduce((n, i) => n + (i.cloudBytes ?? 0), 0) : 0;
}
