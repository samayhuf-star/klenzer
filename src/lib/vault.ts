import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { parseVaultIndex, VaultItem, vaultTotalBytes } from './vaultCore';

export { parseVaultIndex, vaultTotalBytes };
export type { VaultItem };

const VAULT_DIR = `${FileSystem.documentDirectory ?? ''}klenzer-vault/`;
const INDEX_URI = `${VAULT_DIR}vault-index.json`;

async function ensureVaultDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(VAULT_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(VAULT_DIR, { intermediates: true });
  }
}

export async function listVaultItems(): Promise<VaultItem[]> {
  await ensureVaultDir();
  const info = await FileSystem.getInfoAsync(INDEX_URI);
  if (!info.exists) return [];
  const raw = await FileSystem.readAsStringAsync(INDEX_URI);
  const items = parseVaultIndex(raw);
  return items.sort((a, b) => b.addedAt - a.addedAt);
}

async function saveVaultIndex(items: VaultItem[]): Promise<void> {
  await ensureVaultDir();
  await FileSystem.writeAsStringAsync(INDEX_URI, JSON.stringify(items));
}

function extensionFromUri(uri: string, mediaType: 'photo' | 'video'): string {
  const clean = uri.split('?')[0];
  const dot = clean.lastIndexOf('.');
  if (dot > clean.lastIndexOf('/')) {
    const ext = clean.slice(dot + 1).toLowerCase();
    if (/^[a-z0-9]{2,5}$/.test(ext)) return ext;
  }
  return mediaType === 'video' ? 'mp4' : 'jpg';
}

export type ImportAssetInput = {
  uri: string;
  fileName?: string | null;
  type?: 'image' | 'video' | 'livePhoto' | 'pairedVideo' | string | null;
  width?: number;
  height?: number;
  duration?: number | null;
  assetId?: string | null;
};

export async function importToVault(assets: ImportAssetInput[]): Promise<VaultItem[]> {
  await ensureVaultDir();
  const existing = await listVaultItems();
  const added: VaultItem[] = [];

  for (const asset of assets) {
    const mediaType: 'photo' | 'video' = asset.type === 'video' ? 'video' : 'photo';
    const id = `v_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ext = extensionFromUri(asset.fileName || asset.uri, mediaType);
    const filename = asset.fileName || `${id}.${ext}`;
    const destUri = `${VAULT_DIR}${id}.${ext}`;

    await FileSystem.copyAsync({ from: asset.uri, to: destUri });
    const stat = await FileSystem.getInfoAsync(destUri);
    if (!stat.exists) continue;

    added.push({
      id,
      filename,
      vaultUri: destUri,
      mediaType,
      width: asset.width,
      height: asset.height,
      duration: asset.duration ?? undefined,
      size: 'size' in stat && typeof stat.size === 'number' ? stat.size : 0,
      addedAt: Date.now(),
      originalAssetId: asset.assetId ?? undefined,
    });
  }

  if (added.length > 0) {
    await saveVaultIndex([...added, ...existing]);
  }
  return added;
}

export async function removeOriginalsFromLibrary(assetIds: string[]): Promise<boolean> {
  const valid = assetIds.filter(Boolean);
  if (!valid.length) return false;
  try {
    return await MediaLibrary.deleteAssetsAsync(valid);
  } catch {
    return false;
  }
}

export async function exportVaultItemToLibrary(item: VaultItem): Promise<void> {
  await MediaLibrary.saveToLibraryAsync(item.vaultUri);
}

export async function deleteVaultItem(id: string): Promise<VaultItem[]> {
  const existing = await listVaultItems();
  const target = existing.find((i) => i.id === id);
  const next = existing.filter((i) => i.id !== id);
  if (target) {
    try {
      await FileSystem.deleteAsync(target.vaultUri, { idempotent: true });
    } catch {}
  }
  await saveVaultIndex(next);
  return next;
}
