import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Incremental asset-ID hash cache. Maps asset id -> { signature, hash }.
 * The signature (size|dimensions|creationTime) changes whenever the file is edited, so stale hashes are
 * ignored automatically. Repeat opens skip every asset that is already hashed.
 */
export type HashEntry = { sig: string; hash: string };

export const HASH_CACHE_KEY = 'klenzer.hashcache.v1';
export const HASH_CACHE_MAX = 30000;

export type HashStore = {
  load(): Promise<string | null>;
  save(raw: string): Promise<void>;
};

export const asyncStorageHashStore: HashStore = {
  load: () => AsyncStorage.getItem(HASH_CACHE_KEY),
  save: (raw) => AsyncStorage.setItem(HASH_CACHE_KEY, raw),
};

export const assetSignature = (a: { size: number; width: number; height: number; creationTime: number }) =>
  `${a.size}|${a.width}x${a.height}|${a.creationTime}`;

export class HashCache {
  private map = new Map<string, HashEntry>();
  private dirty = false;
  hits = 0;
  misses = 0;

  constructor(private store: HashStore | null = asyncStorageHashStore) {}

  get size() {
    return this.map.size;
  }

  async load(): Promise<void> {
    if (!this.store) return;
    try {
      const raw = await this.store.load();
      if (!raw) return;
      const obj = JSON.parse(raw) as Record<string, [string, string]>;
      for (const [id, v] of Object.entries(obj)) if (Array.isArray(v) && typeof v[0] === 'string' && typeof v[1] === 'string') this.map.set(id, { sig: v[0], hash: v[1] });
    } catch {
      this.map.clear();
    }
  }

  get(id: string, sig: string): string | undefined {
    const e = this.map.get(id);
    if (e && e.sig === sig) {
      this.hits++;
      return e.hash;
    }
    this.misses++;
    return undefined;
  }

  set(id: string, sig: string, hash: string): void {
    this.map.delete(id); // re-insert so the newest entries survive trimming
    this.map.set(id, { sig, hash });
    this.dirty = true;
  }

  /** Persists (trimmed to the newest HASH_CACHE_MAX entries). No-op when nothing changed. */
  async flush(): Promise<void> {
    if (!this.store || !this.dirty) return;
    this.dirty = false;
    try {
      const entries = [...this.map.entries()];
      const kept = entries.length > HASH_CACHE_MAX ? entries.slice(entries.length - HASH_CACHE_MAX) : entries;
      if (kept.length !== entries.length) this.map = new Map(kept);
      const obj: Record<string, [string, string]> = {};
      for (const [id, e] of kept) obj[id] = [e.sig, e.hash];
      await this.store.save(JSON.stringify(obj));
    } catch {}
  }
}
