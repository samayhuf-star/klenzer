import * as FileSystem from 'expo-file-system/legacy';
import { File } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { findDuplicates, timeClusters } from './dupPipeline';
import { HashCache } from './hashCache';
import {
  CategoryLiveStats,
  computeOverallPct,
  emptyLiveStats,
  ScanProgress,
  shouldContinueLibraryPage,
} from './scan-session';
import { isScreenshotDemo, screenshotDemoScanResult } from './screenshot-demo';
import { makeThumbnailHasher } from './thumbnailHasher';
import { fullBytes } from './itemBytes';
import { estimateVideoBytes, LARGE_VIDEO_BYTES } from './videoMetrics';
export { estimateVideoBytes, LARGE_VIDEO_BYTES };

export type Item = {
  id: string;
  uri: string;
  filename: string;
  width: number;
  height: number;
  creationTime: number;
  duration: number;
  size: number; // bytes stored on this device
  /** Bytes of an original that is only in iCloud. Deleting it frees iCloud space, not space on this device. */
  cloudBytes?: number;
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



const PAGE = 400;
const MAX_ASSETS = 60000;
const MAX_MEASURE_DUPS = 2500;
const MAX_MEASURE_SHOTS = 10000;
const MAX_MEASURE_VIDEOS = 1000;
const MAX_MEASURE_LIVE = 4000;
const SIZE_CHUNK = 400;
const MEASURE_CONCURRENCY = 4;
const PROGRESS_THROTTLE_MS = 300;
const DUP_SCAN_GAP_MS = 2000;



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

/** Resolve on-disk file size with fallback to legacy FileSystem.getInfoAsync (for iOS DCIM/sandbox URIs). */
async function readLocalSize(localUri: string): Promise<number> {
  try {
    const s = new File(localUri).size;
    if (typeof s === 'number' && s > 0) return s;
  } catch {}
  try {
    const info = await FileSystem.getInfoAsync(localUri);
    if (info.exists && 'size' in info && typeof info.size === 'number' && info.size > 0) {
      return info.size;
    }
  } catch {}
  return 0;
}

/** Full sizes from Photos' own records (iOS), iCloud originals included. Empty where unsupported. */
async function readFullSizes(items: Item[], signal: { cancelled: boolean }): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (Platform.OS !== 'ios') return out;
  try {
    const { assetSizes } = await import('live-photo-convert');
    const ids = [...new Set(items.map((i) => i.id))];
    for (let i = 0; i < ids.length && !signal.cancelled; i += SIZE_CHUNK) {
      for (const r of await assetSizes(ids.slice(i, i + SIZE_CHUNK))) if (r.bytes > 0) out.set(r.id, r.bytes);
      await yieldFrame();
    }
  } catch {}
  return out;
}

/** Resolve on-disk size and local path without ever downloading from iCloud. */
async function measure(a: Item, fullSizes: Map<string, number>): Promise<void> {
  try {
    const info = await MediaLibrary.getAssetInfoAsync(a.id, { shouldDownloadFromNetwork: false });
    if (info.localUri) {
      a.localUri = info.localUri;
      a.size = await readLocalSize(info.localUri);
    }
  } catch {
    a.size = 0;
  }
  if (a.size > 0) return;
  const full = fullSizes.get(a.id) ?? (a.isVideo && a.duration >= 3 ? estimateVideoBytes(a.width, a.height, a.duration) : 0);
  // The file is here but unreadable, or (Android) there is no iCloud: it counts as on-device.
  if (a.localUri || Platform.OS !== 'ios') a.size = full;
  else if (full > 0) a.cloudBytes = full;
}

/** Yield a full UI frame so taps and navigation stay instant (<100ms) even on 30k+ libraries. */
const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 16));

/** Bounded concurrency (4 in flight), yielding a full frame every 8 items so UI stays responsive. */
async function measureAll(items: Item[], fullSizes: Map<string, number>, onTick: (item: Item) => void, signal: { cancelled: boolean }) {
  let i = 0;
  let sinceYield = 0;
  const worker = async () => {
    while (i < items.length && !signal.cancelled) {
      const item = items[i++];
      await measure(item, fullSizes);
      if (signal.cancelled) return;
      onTick(item);
      if (++sinceYield >= 8) {
        sinceYield = 0;
        await yieldFrame();
      }
    }
  };
  await Promise.all(Array.from({ length: MEASURE_CONCURRENCY }, worker));
}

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
      const phase = n <= 20 ? 'reading' : n <= 28 ? 'grouping' : n <= 40 ? 'measuring' : 'comparing';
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
    live.photosPct = Math.round(readRatio * 40);
    live.videosPct = Math.round(readRatio * 40);
    live.screenshotsPct = Math.round(readRatio * 50);
    live.duplicatesPct = Math.round(readRatio * 20);
    emit('reading', read, Math.max(total, read));

    // Guard against iOS/Android cursor stall or empty final page.
    if (page.assets.length === 0 || (page.endCursor && page.endCursor === after)) break;
    if (!shouldContinueLibraryPage(signal, page.hasNextPage, read, MAX_ASSETS)) break;
    after = page.endCursor;
    // Yield a UI frame between pages so taps never freeze on 30k+ libraries.
    await yieldFrame();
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

  // Phase 1 complete (40%) -> Phase 2: grouping (40% -> 55%) with chunked UI yields.
  live.photos = photos.length;
  live.videos = videos.length;
  live.screenshots = screenshotCount;
  live.photosPct = Math.max(live.photosPct, 40);
  live.videosPct = Math.max(live.videosPct, 40);
  live.screenshotsPct = Math.max(live.screenshotsPct, 50);
  live.duplicatesPct = Math.max(live.duplicatesPct, 20);
  emit('grouping', 0, Math.max(1, photos.length + videos.length), true);

  const screenshots: Item[] = [];
  const liveItems: Item[] = [];
  const nonShotPhotos: MediaLibrary.Asset[] = [];
  for (let idx = 0; idx < photos.length; idx++) {
    if (signal.cancelled) break;
    const a = photos[idx];
    if (isScreenshot(a)) screenshots.push(toItem(a));
    else {
      nonShotPhotos.push(a);
      if (isLive(a)) liveItems.push(toItem(a));
    }
    if (idx > 0 && idx % 2000 === 0) {
      live.photosPct = Math.max(live.photosPct, 40 + Math.round((idx / Math.max(1, photos.length)) * 15));
      emit('grouping', idx, photos.length + videos.length);
      await yieldFrame();
    }
  }
  const videoItems = videos.map(toItem).filter((v) => v.duration >= 3);
  await yieldFrame();

  // Pass 1a, metadata only: same dimensions inside capture-time cluster.
  // Keep whole clusters intact when capping for measurement so pairs are never sliced in half.
  const dupClusters = timeClusters(nonShotPhotos, DUP_SCAN_GAP_MS);
  const dupItems = new Map<string, Item>();
  const dupMeasureList: Item[] = [];
  let candidateExtras = 0;
  for (const list of dupClusters) {
    if (dupMeasureList.length + list.length > MAX_MEASURE_DUPS && dupMeasureList.length > 0) continue;
    candidateExtras += Math.max(0, list.length - 1);
    for (const a of list) {
      const it = toItem(a);
      dupItems.set(a.id, it);
      dupMeasureList.push(it);
    }
  }
  live.duplicates = candidateExtras;
  live.photosPct = Math.max(live.photosPct, 55);
  live.videosPct = Math.max(live.videosPct, 50);
  live.duplicatesPct = Math.max(live.duplicatesPct, 35);
  emit('grouping', photos.length + videos.length, Math.max(1, photos.length + videos.length), true);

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
  // Stage 1: counts, screenshots and Live Photos are known from metadata alone.
  stream({});

  // Phase 3: Measure sizes for everything we might show (bounded & responsive).
  const shotMeasureList = screenshots.slice(0, MAX_MEASURE_SHOTS);
  const videoMeasureList = [...videoItems].sort((a, b) => b.duration - a.duration).slice(0, MAX_MEASURE_VIDEOS);
  const liveMeasureList = liveItems.slice(0, MAX_MEASURE_LIVE);
  const toMeasure = [...dupMeasureList, ...shotMeasureList, ...videoMeasureList, ...liveMeasureList];

  const shotIds = new Set(shotMeasureList.map((i) => i.id));
  let measured = 0;
  let largeVideosFound = 0;
  let reclaimSoFar = 0;

  emit('measuring', 0, toMeasure.length, true);
  const fullSizes = await readFullSizes(toMeasure, signal);
  await measureAll(
    toMeasure,
    fullSizes,
    (item) => {
      measured++;
      if (item.isVideo && fullBytes(item) >= LARGE_VIDEO_BYTES) {
        largeVideosFound++;
        reclaimSoFar += item.size;
      } else if (shotIds.has(item.id) && item.size > 0) {
        reclaimSoFar += item.size;
      }
      const mRatio = toMeasure.length > 0 ? measured / toMeasure.length : 1;
      live.largeVideos = largeVideosFound;
      live.reclaimBytes = reclaimSoFar;
      live.videosPct = 50 + Math.round(mRatio * 50);
      live.screenshotsPct = 50 + Math.round(mRatio * 50);
      live.photosPct = 55 + Math.round(mRatio * 25);
      live.duplicatesPct = 35 + Math.round(mRatio * 25);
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

  const largeVideos = () => videoItems.filter((v) => fullBytes(v) >= LARGE_VIDEO_BYTES).sort((a, b) => fullBytes(b) - fullBytes(a));
  const lv = largeVideos();
  live.largeVideos = lv.length;
  live.videosPct = 100;
  live.screenshotsPct = 100;
  live.photosPct = Math.max(live.photosPct, 80);
  live.duplicatesPct = Math.max(live.duplicatesPct, 60);
  emit('measuring', toMeasure.length, toMeasure.length, true);

  // Stage 2: sizes known, so large videos and reclaimable bytes are real.
  stream({ largeVideos: lv, screenshots: [...screenshots].sort((a, b) => fullBytes(b) - fullBytes(a)) });

  // Phase 4: Pass 1b (size band + iCloud burst fallback) + Pass 2 (perceptual hash of downscaled thumbnails).
  const cache = new HashCache();
  await cache.load();
  const hasher = makeThumbnailHasher(async (c) => c.uri ?? null);
  const candidates = dupMeasureList.map((i) => ({ ...i, uri: i.localUri }));
  emit('comparing', 0, candidates.length, true);
  const { groups, stats } = await findDuplicates(candidates, {
    hasher,
    cache,
    gapMs: DUP_SCAN_GAP_MS,
    yieldFn: yieldFrame,
    shouldStop: () => signal.cancelled,
    onProgress: (done, cTotal) => {
      const cRatio = cTotal > 0 ? done / cTotal : 1;
      live.duplicatesPct = 60 + Math.round(cRatio * 40);
      live.photosPct = 80 + Math.round(cRatio * 20);
      emit('comparing', done, cTotal);
    },
  });
  await cache.flush();

  // A Live Photo's clip and any edits also take space. Added only now: the duplicate pass compares the bare photo files.
  for (const it of toMeasure) if (it.size > 0) it.size = Math.max(it.size, fullSizes.get(it.id) ?? 0);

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
    screenshots: screenshots.sort((a, b) => fullBytes(b) - fullBytes(a)),
    largeVideos: lv,
    livePhotos: liveItems.sort((a, b) => fullBytes(b) - fullBytes(a)),
    stats: { candidates: stats.candidates, hashed: stats.hashed, cacheHits: stats.cacheHits },
  };
}

/** Bytes on this device. For the size shown next to a category, use sumFull. */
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
