import { Candidate, findDuplicates, Hasher } from './dupPipeline';
import { HashCache } from './hashCache';
import { dHashFromGray } from './perceptualHash';

/**
 * Deterministic synthetic library + hashing workload for benchmarking the scan pipeline.
 * No randomness beyond a seeded LCG, so every run builds the same 2,000 items.
 */
export type SynthItem = Candidate & { content: number };

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const DIMS = [
  [4032, 3024],
  [3024, 4032],
  [1170, 2532],
  [2316, 3088],
];

/**
 * 2,000 photos: ~7% in exact-copy duplicate groups (pairs and triples), ~10% burst frames
 * (same sensor + timestamp cluster + similar size, but different content), the rest unique.
 */
export function buildSyntheticLibrary(total = 2000): { items: SynthItem[]; duplicateGroups: number; duplicateExtras: number } {
  const rnd = lcg(20261219);
  const items: SynthItem[] = [];
  let content = 0;
  let t = Date.UTC(2024, 0, 1);
  let duplicateGroups = 0;
  let duplicateExtras = 0;
  const push = (dim: number[], time: number, size: number, c: number) =>
    items.push({ id: `a${items.length}`, uri: `file://a${items.length}.jpg`, width: dim[0], height: dim[1], creationTime: time, size, content: c });
  while (items.length < total) {
    t += 60_000 + Math.floor(rnd() * 3_600_000);
    const dim = DIMS[Math.floor(rnd() * DIMS.length)];
    const baseSize = 1_500_000 + Math.floor(rnd() * 4_000_000);
    const roll = rnd();
    if (roll < 0.045) {
      // exact copies: same capture time, size, content
      const n = rnd() < 0.8 ? 2 : 3;
      const c = content++;
      for (let k = 0; k < n && items.length < total; k++) push(dim, t, baseSize, c);
      duplicateGroups++;
      duplicateExtras += n - 1;
    } else if (roll < 0.1) {
      // burst: 3 different frames within 300ms, near-identical size
      for (let k = 0; k < 3 && items.length < total; k++) push(dim, t + k * 150, baseSize + k * 900, content++);
    } else {
      push(dim, t, baseSize, content++);
    }
  }
  return { items, duplicateGroups, duplicateExtras };
}

/** Pretend-decode a thumbnail: deterministic 96x96 gray image from the content id, then dHash it (real CPU work). */
export function syntheticHash(content: number): string {
  const W = 96;
  const px = new Uint8Array(W * W);
  const rnd = lcg(content * 2654435761 + 1);
  // blocky low-frequency image so the hash is stable and distinct per content
  const blocks = new Uint8Array(64);
  for (let i = 0; i < blocks.length; i++) blocks[i] = Math.floor(rnd() * 256);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) px[y * W + x] = blocks[(y >> 4) * 8 + (x >> 4)] ^ ((x * 7 + y * 13) & 7);
  return dHashFromGray(px, W, W);
}

export type BenchResult = { ms: number; groups: number; hashed: number; cacheHits: number };

const now = () => Number(process.hrtime.bigint()) / 1e6;

/** Before: single pass. Hash every photo, then bucket by hash. */
export async function runNaive(items: SynthItem[]): Promise<BenchResult> {
  const t0 = now();
  const buckets = new Map<string, number>();
  for (const it of items) {
    const h = syntheticHash(it.content);
    buckets.set(h, (buckets.get(h) ?? 0) + 1);
  }
  let groups = 0;
  for (const n of buckets.values()) if (n > 1) groups++;
  return { ms: now() - t0, groups, hashed: items.length, cacheHits: 0 };
}

/** After: two-pass (metadata clusters first, hash candidates only) + incremental cache. */
export async function runTwoPass(items: SynthItem[], cache: HashCache): Promise<BenchResult> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const hasher: Hasher = async (c) => syntheticHash(byId.get(c.id)!.content);
  const t0 = now();
  const { groups, stats } = await findDuplicates(items, { hasher, cache, concurrency: 6, yieldFn: () => Promise.resolve() });
  return { ms: now() - t0, groups: groups.length, hashed: stats.hashed, cacheHits: stats.cacheHits };
}
