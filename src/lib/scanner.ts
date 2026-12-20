import * as MediaLibrary from 'expo-media-library/legacy';
import { File } from 'expo-file-system';
import { findDuplicates, timeClusters } from './dupPipeline';
import { HashCache } from './hashCache';
import {
  CategoryLiveStats,
  computeOverallPct,
  emptyLiveStats,
  ScanProgress,
  shouldContinueLibraryPage,
} from './scan-session';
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

export type Progress = ScanProgress;

export const LARGE_VIDEO_BYTES = 100 * 1e6;

const PAGE = 400;
const MAX_ASSETS = 60000;
const MAX_MEASURE_DUPS = 2500;
const MAX_MEASURE_SHOTS = 1500;
const MAX_MEASURE_VIDEOS = 1000;
const MAX_MEASURE_LIVE = 1000;
const PROGRESS_THROTTLE_MS = 220;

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
async function measureAll(items: Item[], onTick: (item: Item) => void, signal: { cancelled: boolean }) {
  let i = 0;
  let sinceYield = 0;
  const worker = async () => {
    while (i < items.length && !signal.cancelled) {
      const item = items[i++];
      await measure(item);
      if (signal.cancelled) return;
      onTick(item);
      if (++sinceYield >= 24) {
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
  let lastPct = 0;
  let lastEmitAt = 0;
  const live: CategoryLiveStats = emptyLiveStats();

  const emit = (phase: Progress['phase'], done: number, total: number, force = false) => {
    if (signal.cancelled) return;
    const now = Date.now();
    if (!force && now - lastEmitAt < PROGRESS_THROTTLE_MS) return;
    lastEmitAt = now;
    lastPct = computeOverallPct(phase, done, total, lastPct);
    onProgress({
      phase,
      done,
      total,
      overallPct: lastPct,
      live: { ...live },
    });
  };

  if (isScreenshotDemo()) {
    const total = 48;
    for (let n = 1; n <= total; n += 1) {
      if (signal.cancelled) break;
      const phase = n <= 24 ? 'reading' : n <= 38 ? 'measuring' : 'comparing';
      live.photos = Math.round((n / total) * 320);
      live.videos = Math.round((n / total) * 28);
      live.screenshots = Math.round((n / total) * 42);
      live.duplicates = Math.round((n / total) * 36);
      live.largeVideos = Math.round((n / total) * 6);
      const pct = Math.round((n / total) * 100);
      live.photosPct = pct;
      live.videosPct = pct;
      live.screenshotsPct = pct;
      live.duplicatesPct = pct;
      emit(phase, n, total, true);
      await new Promise((r) => setTimeout(r, 8));
    }
    return screenshotDemoScanResult();
  }

  const photos: MediaLibrary.Asset[] = [];
  const videos: MediaLibrary.Asset[] = [];
  let screenshotCount = 0;

  let after: string | undefined;
  let total = 0;
  let read = 0;
  emit('reading', 0, 0, true);

  for (;;) {
    if (signal.cancelled) break;
    const page = await MediaLibrary.getAssetsAsync({
      first: PAGE,
      after,
      mediaType: ['photo', 'video'],
      sortBy: [[MediaLibrary.SortBy.creationTime, false]],
    });
    if (signal.cancelled) break;
    total = Math.max(total, page.totalCount);
    for (const a of page.assets) {
      if (a.mediaType === 'video') {
        videos.push(a);
      } else {
        photos.push(a);
        if (isScreenshot(a)) screenshotCount++;
      }
    }
    read += page.assets.length;

    const readRatio = total > 0 ? Math.min(1, read / total) : 1;
    live.photos = photos.length;
    live.videos = videos.length;
    live.screenshots = screenshotCount;
    live.photosPct = Math.round(readRatio * 45);
    live.videosPct = Math.round(readRatio * 45);
    live.screenshotsPct = Math.round(readRatio * 55);
    live.duplicatesPct = Math.round(readRatio * 20);
    emit('reading', read, Math.max(total, read));

    // Guard against iOS/Android cursor stall or empty final page.
    if (page.assets.length === 0 || (page.endCursor && page.endCursor === after)) break;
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

  // Reading phase complete (force monotonic floor at 40%).
  live.photos = photos.length;
  live.videos = videos.length;
  live.screenshots = screenshotCount;
  live.photosPct = Math.max(live.photosPct, 45);
  live.videosPct = Math.max(live.videosPct, 45);
  live.screenshotsPct = Math.max(live.screenshotsPct, 55);
  live.duplicatesPct = Math.max(live.duplicatesPct, 20);
  emit('reading', Math.max(total, read), Math.max(total, read), true);

  const screenshots = photos.filter(isScreenshot).map(toItem);
  const liveItems = photos.filter(isLive).map(toItem);
  const videoItems = videos.map(toItem).filter((v) => v.duration >= 3);

  // Pass 1a, metadata only: same dimensions inside one capture-time cluster.
  const dupAssets = timeClusters(photos.filter((a) => !isScreenshot(a)));
  const dupItems = new Map<string, Item>();
  let candidateExtras = 0;
  for (const list of dupAssets) {
    candidateExtras += Math.max(0, list.length - 1);
    for (const a of list) dupItems.set(a.id, toItem(a));
  }
  live.duplicates = candidateExtras;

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

  // Measure sizes for everything we might show (bounded so 30k+ libraries finish smoothly).
  const dupMeasureList = [...dupItems.values()].slice(0, MAX_MEASURE_DUPS);
  const shotMeasureList = screenshots.slice(0, MAX_MEASURE_SHOTS);
  const videoMeasureList = [...videoItems].sort((a, b) => b.duration - a.duration).slice(0, MAX_MEASURE_VIDEOS);
  const liveMeasureList = liveItems.slice(0, MAX_MEASURE_LIVE);
  const toMeasure = [...dupMeasureList, ...shotMeasureList, ...videoMeasureList, ...liveMeasureList];

  const shotIds = new Set(shotMeasureList.map((i) => i.id));
  let measured = 0;
  let largeVideosFound = 0;
  let reclaimSoFar = 0;

  emit('measuring', 0, toMeasure.length, true);
  await measureAll(
    toMeasure,
    (item) => {
      measured++;
      if (item.isVideo && item.size >= LARGE_VIDEO_BYTES) {
        largeVideosFound++;
        reclaimSoFar += item.size;
      } else if (shotIds.has(item.id) && item.size > 0) {
        reclaimSoFar += item.size;
      }
      const mRatio = toMeasure.length > 0 ? measured / toMeasure.length : 1;
      live.largeVideos = largeVideosFound;
      live.reclaimBytes = reclaimSoFar;
      live.videosPct = 45 + Math.round(mRatio * 55);
      live.screenshotsPct = 55 + Math.round(mRatio * 45);
      live.photosPct = 45 + Math.round(mRatio * 30);
      live.duplicatesPct = 20 + Math.round(mRatio * 30);
      emit('measuring', measured, toMeasure.length);
    },
    signal,
  );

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

  const largeVideos = () => videoItems.filter((v) => v.size >= LARGE_VIDEO_BYTES).sort((a, b) => b.size - a.size);
  const lv = largeVideos();
  live.largeVideos = lv.length;
  live.videosPct = 100;
  live.screenshotsPct = 100;
  live.photosPct = Math.max(live.photosPct, 75);
  live.duplicatesPct = Math.max(live.duplicatesPct, 50);
  emit('measuring', toMeasure.length, toMeasure.length, true);

  // Stage 2: sizes known, so large videos and reclaimable bytes are real.
  stream({ largeVideos: lv, screenshots: [...screenshots].sort((a, b) => b.size - a.size) });

  // Pass 1b (size band) + Pass 2 (perceptual hash of downscaled thumbnails, candidate groups only, cached by asset id).
  const cache = new HashCache();
  await cache.load();
  const hasher = makeThumbnailHasher(async (c) => c.uri ?? null);
  const candidates = dupMeasureList.map((i) => ({ ...i, uri: i.localUri }));
  emit('comparing', 0, candidates.length, true);
  const { groups, stats } = await findDuplicates(candidates, {
    hasher,
    cache,
    yieldFn: yieldToUi,
    shouldStop: () => signal.cancelled,
    onProgress: (done, cTotal) => {
      const cRatio = cTotal > 0 ? done / cTotal : 1;
      live.duplicatesPct = 50 + Math.round(cRatio * 50);
      live.photosPct = 75 + Math.round(cRatio * 25);
      emit('comparing', done, cTotal);
    },
  });
  await cache.flush();

  const duplicates: DuplicateGroup[] = groups.map((g, n) => ({
    key: `${g[0].width}x${g[0].height}|${g[0].creationTime}#${n}`,
    items: g.map((c) => dupItems.get(c.id)!),
  }));
  duplicates.sort((a, b) => b.items[0].creationTime - a.items[0].creationTime);

  live.duplicates = dupExtraCount(duplicates);
  live.duplicatesPct = 100;
  live.photosPct = 100;
  live.videosPct = 100;
  live.screenshotsPct = 100;
  live.reclaimBytes = Math.max(live.reclaimBytes, dupReclaimable(duplicates) + sum(lv));
  emit('comparing', candidates.length, candidates.length, true);

  return {
    scannedAt: Date.now(),
    photoCount: photos.length,
    videoCount: videos.length,
    duplicates,
    screenshots: screenshots.sort((a, b) => b.size - a.size),
    largeVideos: lv,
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
