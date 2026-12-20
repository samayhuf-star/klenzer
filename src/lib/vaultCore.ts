export type VaultItem = {
  id: string;
  filename: string;
  vaultUri: string;
  mediaType: 'photo' | 'video';
  width?: number;
  height?: number;
  duration?: number;
  size: number;
  addedAt: number;
  originalAssetId?: string;
};

/** Pure deterministic salted hash for 4-digit PIN verification (no extra native crypto dependency). */
export function hashPin(pin: string, salt: string): string {
  const input = `klenzer:vault:v1:${salt}:${pin}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i) ^ ((round * 31) & 0xff);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + round), 0x85ebca6b) >>> 0;
    }
    h1 = ((h1 << 13) | (h1 >>> 19)) >>> 0;
    h2 = ((h2 << 7) | (h2 >>> 25)) >>> 0;
  }
  return `${salt}:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function verifyPinRecord(pin: string, storedRecord: string | null): boolean {
  if (!storedRecord || !isValidPinFormat(pin)) return false;
  const idx = storedRecord.indexOf(':');
  if (idx <= 0) return false;
  const salt = storedRecord.slice(0, idx);
  return hashPin(pin, salt) === storedRecord;
}

export function parseVaultIndex(raw: string | null): VaultItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is VaultItem =>
        !!i &&
        typeof i.id === 'string' &&
        typeof i.vaultUri === 'string' &&
        (i.mediaType === 'photo' || i.mediaType === 'video'),
    );
  } catch {
    return [];
  }
}

export function vaultTotalBytes(items: VaultItem[]): number {
  return items.reduce((sum, item) => sum + (Number.isFinite(item.size) ? item.size : 0), 0);
}
