import { pass1Groups } from './dupPipeline';
import { HashCache } from './hashCache';
import { dHashFromGray, hamming } from './perceptualHash';
import { buildSyntheticLibrary, runNaive, runTwoPass, syntheticHash } from './scanBenchmark';

describe('perceptual hash', () => {
  it('is stable for identical pixels and far apart for different content', () => {
    expect(syntheticHash(1)).toBe(syntheticHash(1));
    expect(hamming(syntheticHash(1), syntheticHash(2))).toBeGreaterThan(10);
    expect(dHashFromGray(new Uint8Array(81).fill(7), 9, 9)).toBe('0000000000000000');
  });
});

describe('pass 1 clustering', () => {
  it('groups same-dimension photos within a timestamp cluster and size band only', () => {
    const base = { width: 100, height: 100 };
    const groups = pass1Groups([
      { id: 'a', ...base, creationTime: 1_700_000_000_000, size: 1000 },
      { id: 'b', ...base, creationTime: 1_700_000_000_400, size: 1010 },
      { id: 'c', ...base, creationTime: 1_700_000_900_000, size: 1000 }, // far in time
      { id: 'd', ...base, creationTime: 1_700_000_000_200, size: 5000 }, // size outlier
      { id: 'e', width: 50, height: 50, creationTime: 1_700_000_000_000, size: 1000 }, // other dims
    ]);
    expect(groups.map((g) => g.map((i) => i.id).sort())).toEqual([['a', 'b']]);
  });
});

describe('scan benchmark: naive single-pass vs two-pass + incremental cache (2,000 items)', () => {
  it('finds the same duplicates, hashes far fewer photos, and is measurably faster', async () => {
    const { items, duplicateGroups } = buildSyntheticLibrary(2000);
    expect(items).toHaveLength(2000);

    // warm the JIT so the first measured run is not penalised
    await runNaive(items.slice(0, 200));
    await runTwoPass(items.slice(0, 200), new HashCache(null));

    const naive = await runNaive(items);
    const coldCache = new HashCache(null);
    const first = await runTwoPass(items, coldCache); // first open: nothing cached yet
    const repeat = await runTwoPass(items, coldCache); // repeat open: everything candidate-side is cached

    // Correctness: identical duplicate groups as the exhaustive baseline.
    expect(first.groups).toBe(duplicateGroups);
    expect(naive.groups).toBe(duplicateGroups);
    expect(repeat.groups).toBe(duplicateGroups);

    // Work reduction is deterministic.
    expect(naive.hashed).toBe(2000);
    expect(first.hashed).toBeLessThan(naive.hashed * 0.25);
    expect(repeat.hashed).toBe(0);
    expect(repeat.cacheHits).toBe(first.hashed);

    const firstSpeedup = naive.ms / first.ms;
    const repeatSpeedup = naive.ms / Math.max(repeat.ms, 0.01);
    console.log(
      `[scan-benchmark] 2000 items, ${duplicateGroups} duplicate groups\n` +
        `  BEFORE naive single-pass (hash all 2000):   ${naive.ms.toFixed(1)} ms\n` +
        `  AFTER  two-pass, first open (${first.hashed} hashed):    ${first.ms.toFixed(1)} ms  -> ${firstSpeedup.toFixed(1)}x faster\n` +
        `  AFTER  two-pass + cache, repeat open (0 hashed): ${repeat.ms.toFixed(1)} ms  -> ${repeatSpeedup.toFixed(1)}x faster`,
    );
    expect(firstSpeedup).toBeGreaterThan(2);
    expect(repeatSpeedup).toBeGreaterThan(firstSpeedup);
  });

  it('invalidates a cached hash when the asset signature changes (edited photo)', async () => {
    const cache = new HashCache(null);
    cache.set('x', '100|10x10|5', 'abcd');
    expect(cache.get('x', '100|10x10|5')).toBe('abcd');
    expect(cache.get('x', '101|10x10|5')).toBeUndefined();
  });

  it('persists and reloads the cache through a store', async () => {
    let saved = '';
    const store = { load: async () => (saved || null), save: async (r: string) => void (saved = r) };
    const a = new HashCache(store);
    a.set('id1', 's1', 'h1');
    await a.flush();
    const b = new HashCache(store);
    await b.load();
    expect(b.get('id1', 's1')).toBe('h1');
  });
});
