import * as MediaLibrary from 'expo-media-library/legacy';
import { File } from 'expo-file-system';
import { findDuplicates, timeClusters } from './dupPipeline';
import { HashCache } from './hashCache';
import { shouldContinueLibraryPage } from './scan-session';
import { makeThumbnailHasher } from './thumbnailHasher';
import { isScreenshotDemo, screenshotDemoScanResult } from './screenshot-demo';

export type Item = {
  id: string;
  uri: string;
  filename: string;
  width: number;
  height: number;
  creationTime: number;
  duration: number;
  size: number; // bytes, 0 if unknown (e.g. iCloud-only original)
  /** On-device file path when the original is local (never downloaded from iCloud). Used for thumbnail hashing. */
  localUri?: string;
  isVideo: boolean;
};

export type DuplicateGroup = { key: string; items: Item[] };

export type ScanResult = {
  scannedAt: number;
  photoCount: number;
  videoCount: number;
  duplicates: DuplicateGroup[];
  screenshots: Item[];
  largeVideos: Item[];
  livePhotos: Item[];
  /** True while a deep scan is still streaming; lists may grow as later passes finish. */
  partial?: boolean;
  /** Pass-2 hashing stats, for analytics and the benchmark. */
  stats?: { candidates: number; hashed: number; cacheHits: number };
};

export type Progress = { phase: 'reading' | 'measuring' | 'comparing'; done: number; total: number };

export const LARGE_VIDEO_BYTES = 100 * 1e6;

const PAGE = 400;
const MAX_ASSETS = 60000;
const MAX_MEASURE = 4000;

const toItem = (a: MediaLibrary.Asset): Item => ({
  id: a.id,
  uri: a.uri,
  filename: a.filename,
  width: a.width,
  height: a.height,
  creationTime: a.creationTime,
  duration: a.duration,
  size: 0,
  isVideo: a.mediaType === 'video',
});

const isLive = (a: MediaLibrary.Asset) =>
  a.mediaType === 'photo' && !!a.mediaSubtypes?.includes('livePhoto') && !isScreenshot(a);

const isScreenshot = (a: MediaLibrary.Asset) =>
  a.mediaType === 'photo' &&
  (a.mediaSubtypes?.includes('screenshot') || /^screenshot/i.test(a.filename));

/** Resolve on-disk size and local path without ever downloading from iCloud. */
async function measure(a: Item): Promise<void> {
  try {
    const info = await MediaLibrary.getAssetInfoAsync(a.id, { shouldDownloadFromNetwork: false });
    if (!info.localUri) return;
    a.localUri = info.localUri;
    a.size = new File(info.localUri).size ?? 0;
  } catch {
    a.size = 0;
  }
}

/** Bounded concurrency (8 in flight), yielding to the UI thread every few batches. */
async function measureAll(items: Item[], onTick: () => void, signal: { cancelled: boolean }) {
  let i = 0;
  let sinceYield = 0;
  const worker = async () => {
    while (i < items.length && !signal.cancelled) {
      await measure(items[i++]);
      onTick();
      if (++sinceYield >= 32) {
        sinceYield = 0;
        await yieldToUi();
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
}

const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

export async function scanLibrary(
  onProgress: (p: Progress) => void,
  signal: { cancelled: boolean } = { cancelled: false },
  /** Streams a usable (partial) result as each stage finishes, so Home fills in live instead of waiting. */
  onPartial: (r: ScanResult) => void = () => {},
): Promise<ScanResult> {
  if (isScreenshotDemo()) {
    const total = 48;
    for (let n = 1; n <= total; n += 1) {
      if (signal.cancelled) break;
      onProgress({ phase: n <= 32 ? 'reading' : 'measuring', done: n, total });
      await new Promise((r) => setTimeout(r, 8));
    }
    return screenshotDemoScanResult();
  }
  const photos: MediaLibrary.Asset[] = [];
  const videos: MediaLibrary.Asset[] = [];

  let after: string | undefined;
  let total = 0;
  let read = 0;
  for (;;) {
    if (signal.cancelled) break;
    const page = await MediaLibrary.getAssetsAsync({
      first: PAGE,
      after,
      mediaType: ['photo', 'video'],
      sortBy: [[MediaLibrary.SortBy.creationTime, false]],
    });
    if (signal.cancelled) break;
    total = page.totalCount;
    for (const a of page.assets) (a.mediaType === 'video' ? videos : photos).push(a);
    read += page.assets.length;
    onProgress({ phase: 'reading', done: read, total });
    if (!shouldContinueLibraryPage(signal, page.hasNextPage, read, MAX_ASSETS)) break;
    after = page.endCursor;
  }

  if (signal.cancelled) {
    return {
      scannedAt: Date.now(),
      photoCount: photos.length,
      videoCount: videos.length,
      duplicates: [],
      screenshots: [],
      largeVideos: [],
      livePhotos: [],
    };
  }

  const screenshots = photos.filter(isScreenshot).map(toItem);
  const liveItems = photos.filter(isLive).map(toItem);
  const videoItems = videos.map(toItem).filter((v) => v.duration >= 3);

  const stream = (extra: Partial<ScanResult>) =>
    onPartial({
      scannedAt: Date.now(),
      photoCount: photos.length,
      videoCount: videos.length,
      duplicates: [],
      screenshots,
      largeVideos: [],
      livePhotos: liveItems,
      partial: true,
      ...extra,
    });
  // Stage 1 (instant): counts, screenshots and Live Photos are known from metadata alone.
  stream({});

  // Pass 1a, metadata only: same dimensions inside one capture-time cluster. Only these files get measured/hashed.
  const dupAssets = timeClusters(photos.filter((a) => !isScreenshot(a)));
  const dupItems = new Map<string, Item>();
  for (const list of dupAssets) for (const a of list) dupItems.set(a.id, toItem(a));

  // Measure sizes for everything we might show (bounded).
  const toMeasure = [...dupItems.values(), ...screenshots.slice(0, MAX_MEASURE), ...videoItems, ...liveItems.slice(0, MAX_MEASURE)];
  let measured = 0;
  onProgress({ phase: 'measuring', done: 0, total: toMeasure.length });
  await measureAll(toMeasure, () => onProgress({ phase: 'measuring', done: ++measured, total: toMeasure.length }), signal);
  const largeVideos = () => videoItems.filter((v) => v.size >= LARGE_VIDEO_BYTES).sort((a, b) => b.size - a.size);
  // Stage 2: sizes known, so large videos and reclaimable bytes are real.
  if (!signal.cancelled) stream({ largeVideos: largeVideos(), screenshots: [...screenshots].sort((a, b) => b.size - a.size) });

  // Pass 1b (size band) + Pass 2 (perceptual hash of downscaled thumbnails, candidate groups only, cached by asset id).
  const cache = new HashCache();
  await cache.load();
  const hasher = makeThumbnailHasher(async (c) => c.uri ?? null);
  const candidates = [...dupItems.values()].map((i) => ({ ...i, uri: i.localUri }));
  onProgress({ phase: 'comparing', done: 0, total: candidates.length });
  const { groups, stats } = await findDuplicates(candidates, {
    hasher,
    cache,
    yieldFn: yieldToUi,
    shouldStop: () => signal.cancelled,
    onProgress: (done, total) => onProgress({ phase: 'comparing', done, total }),
  });
  await cache.flush();

  const duplicates: DuplicateGroup[] = groups.map((g, n) => ({
    key: `${g[0].width}x${g[0].height}|${g[0].creationTime}#${n}`,
    items: g.map((c) => dupItems.get(c.id)!),
  }));
  duplicates.sort((a, b) => b.items[0].creationTime - a.items[0].creationTime);

  return {
    scannedAt: Date.now(),
    photoCount: photos.length,
    videoCount: videos.length,
    duplicates,
    screenshots: screenshots.sort((a, b) => b.size - a.size),
    largeVideos: largeVideos(),
    livePhotos: liveItems.sort((a, b) => b.size - a.size),
    stats: { candidates: stats.candidates, hashed: stats.hashed, cacheHits: stats.cacheHits },
  };
}

export const sum = (items: Item[]) => items.reduce((n, i) => n + i.size, 0);

/** Items safe to pre-select in a duplicate group: everything except the one we keep. */
export const dupExtras = (g: DuplicateGroup) => g.items.slice(1);

export const dupReclaimable = (groups: DuplicateGroup[]) => groups.reduce((n, g) => n + sum(dupExtras(g)), 0);
export const dupExtraCount = (groups: DuplicateGroup[]) => groups.reduce((n, g) => n + g.items.length - 1, 0);

export async function deleteItems(items: Item[]): Promise<boolean> {
  if (!items.length) return false;
  if (isScreenshotDemo()) return true;
  // The OS shows its own confirmation dialog; resolves false if the user cancels.
  return MediaLibrary.deleteAssetsAsync(items.map((i) => i.id));
}
