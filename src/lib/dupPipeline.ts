import { assetSignature, HashCache } from './hashCache';
import { hamming, HASH_MATCH_BITS } from './perceptualHash';

/**
 * Two-pass duplicate detection.
 *  Pass 1 (metadata only, free): cluster photos by pixel dimensions + capture-time cluster, then by file size.
 *  Pass 2 (expensive): perceptual-hash thumbnails for candidate groups only, skipping anything in the hash cache.
 */
export type Candidate = { id: string; uri?: string; width: number; height: number; creationTime: number; size: number };

/** Photos taken within this gap on the same sensor size form one timestamp cluster. */
export const CLUSTER_GAP_MS = 1000;
/** Max relative file-size spread inside a candidate group. */
export const PASS1_SIZE_BAND = 0.05;
/** Concurrent thumbnail hashes in flight. */
export const HASH_CONCURRENCY = 4;

export type Hasher = (c: Candidate) => Promise<string | null>;

export type PipelineStats = { candidates: number; groups: number; hashed: number; cacheHits: number; hashFailures: number };

const toMs = (t: number) => (t < 1e11 ? t * 1000 : t);

/** Pass 1a (metadata only, before any file is touched): same dimensions + capture-time cluster. */
export function timeClusters<T extends Pick<Candidate, 'width' | 'height' | 'creationTime'>>(items: T[], gapMs = CLUSTER_GAP_MS): T[][] {
  const byDims = new Map<string, T[]>();
  for (const it of items) {
    const key = `${it.width}x${it.height}`;
    const l = byDims.get(key);
    if (l) l.push(it);
    else byDims.set(key, [it]);
  }
  const out: T[][] = [];
  for (const list of byDims.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.creationTime - b.creationTime);
    let cluster: T[] = [];
    const flush = () => {
      if (cluster.length > 1) out.push(cluster);
      cluster = [];
    };
    for (const it of list) {
      if (cluster.length && toMs(it.creationTime) - toMs(cluster[cluster.length - 1].creationTime) > gapMs) flush();
      cluster.push(it);
    }
    flush();
  }
  return out;
}

/** Pass 1: time clusters, then file-size band (with tight-burst fallback for iCloud-optimized size=0 assets). */
export function pass1Groups<T extends Candidate>(items: T[], gapMs = CLUSTER_GAP_MS, sizeBand = PASS1_SIZE_BAND): T[][] {
  return timeClusters(items, gapMs).flatMap((c) => splitBySize(c, sizeBand));
}

function splitBySize<T extends Candidate>(cluster: T[], band: number): T[][] {
  const sized = cluster.filter((it) => it.size > 0).sort((a, b) => b.size - a.size);
  const unsized = cluster.filter((it) => it.size <= 0);
  const out: T[][] = [];

  let cur: T[] = [];
  for (const it of sized) {
    if (cur.length && (cur[0].size - it.size) / cur[0].size > band) {
      if (cur.length > 1) out.push(cur);
      cur = [];
    }
    cur.push(it);
  }
  if (cur.length > 1) out.push(cur);

  // iCloud-optimized photos have size===0 because originals aren't downloaded locally.
  // Keep tight same-dimension burst/duplicate clusters (<= 1s apart) instead of dropping them to 0.
  if (unsized.length > 1) {
    unsized.sort((a, b) => a.creationTime - b.creationTime);
    let uCur: T[] = [];
    for (const it of unsized) {
      if (uCur.length && toMs(it.creationTime) - toMs(uCur[uCur.length - 1].creationTime) > CLUSTER_GAP_MS) {
        if (uCur.length > 1) out.push(uCur);
        uCur = [];
      }
      uCur.push(it);
    }
    if (uCur.length > 1) out.push(uCur);
  }

  return out;
}

/** Bounded-concurrency map. Yields to the UI between batches so the app stays responsive. */
export async function mapBounded<T, R>(
  list: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
  opts: { yieldEvery?: number; yieldFn?: () => Promise<void>; shouldStop?: () => boolean } = {},
): Promise<R[]> {
  const out = new Array<R>(list.length);
  let next = 0;
  let sinceYield = 0;
  const yieldEvery = opts.yieldEvery ?? concurrency * 2;
  const worker = async () => {
    while (next < list.length && !opts.shouldStop?.()) {
      const i = next++;
      out[i] = await fn(list[i], i);
      if (opts.yieldFn && ++sinceYield >= yieldEvery) {
        sinceYield = 0;
        await opts.yieldFn();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, list.length)) }, worker));
  return out;
}

/** Pass 2 inside one candidate group: union items whose hashes sit within `maxBits` of each other. */
function clusterByHash<T extends Candidate>(group: T[], hashes: (string | null)[], maxBits: number): T[][] {
  const parent = group.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      const a = hashes[i];
      const b = hashes[j];
      const dt = Math.abs(toMs(group[i].creationTime) - toMs(group[j].creationTime));
      const same =
        a && b
          ? hamming(a, b) <= maxBits
          : group[i].size > 0 && group[j].size > 0
            ? group[i].creationTime === group[j].creationTime &&
              Math.abs(group[i].size - group[j].size) / group[i].size <= 0.01
            : group[i].size <= 0 && group[j].size <= 0 && dt <= CLUSTER_GAP_MS;
      if (same) parent[find(i)] = find(j);
    }
  }
  const buckets = new Map<number, T[]>();
  group.forEach((it, i) => {
    const r = find(i);
    const l = buckets.get(r);
    if (l) l.push(it);
    else buckets.set(r, [it]);
  });
  return [...buckets.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => b.size - a.size));
}

export async function findDuplicates<T extends Candidate>(
  photos: T[],
  opts: {
    hasher: Hasher;
    cache: HashCache;
    concurrency?: number;
    maxBits?: number;
    gapMs?: number;
    yieldFn?: () => Promise<void>;
    shouldStop?: () => boolean;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<{ groups: T[][]; stats: PipelineStats }> {
  const maxBits = opts.maxBits ?? HASH_MATCH_BITS;
  const candidates = pass1Groups(photos, opts.gapMs ?? CLUSTER_GAP_MS);
  const flat = candidates.flat();
  const stats: PipelineStats = { candidates: flat.length, groups: 0, hashed: 0, cacheHits: 0, hashFailures: 0 };
  const hashOf = new Map<string, string | null>();
  let done = 0;
  await mapBounded(
    flat,
    opts.concurrency ?? HASH_CONCURRENCY,
    async (c) => {
      if (c.size <= 0 && !c.uri) {
        hashOf.set(c.id, null);
        opts.onProgress?.(++done, flat.length);
        return;
      }
      const sig = assetSignature(c);
      let h: string | null | undefined = opts.cache.get(c.id, sig);
      if (h) stats.cacheHits++;
      else {
        h = await opts.hasher(c);
        if (h) {
          opts.cache.set(c.id, sig, h);
          stats.hashed++;
        } else stats.hashFailures++;
      }
      hashOf.set(c.id, h ?? null);
      opts.onProgress?.(++done, flat.length);
    },
    { yieldFn: opts.yieldFn, shouldStop: opts.shouldStop },
  );
  const groups: T[][] = [];
  for (const g of candidates) groups.push(...clusterByHash(g, g.map((c) => hashOf.get(c.id) ?? null), maxBits));
  stats.groups = groups.length;
  return { groups, stats };
}
