export type SwipeKind = 'duplicates' | 'screenshots' | 'live';

export type SwipePhoto = {
  id: string;
  uri: string;
  filename: string;
  size: number;
  kind: SwipeKind;
};

export const SWIPE_EMPTY = {
  title: 'Swipe to organize',
  body: 'Scan first, then flick through photos. Left sets one aside to review. Right keeps it. Nothing is deleted until you confirm.',
  cta: 'Scan Photos to Start',
  organizing: 'Start Organizing',
} as const;

export const SWIPE_CUES = [
  { id: 'left', label: 'Swipe left to review' },
  { id: 'right', label: 'Swipe right to keep' },
  { id: 'device', label: 'Scanned on your phone' },
] as const;

type DeckInput = {
  duplicates: { items: Omit<SwipePhoto, 'kind'>[] }[];
  screenshots: Omit<SwipePhoto, 'kind'>[];
  livePhotos: Omit<SwipePhoto, 'kind'>[];
} | null;

/** Photos worth swiping: duplicate extras, screenshots, and Live Photos. Empty until a scan exists. */
export function swipeDeck(result: DeckInput): SwipePhoto[] {
  if (!result) return [];
  const extras = result.duplicates.flatMap((group) => group.items.slice(1).map((item) => ({ ...item, kind: 'duplicates' as const })));
  const shots = result.screenshots.map((item) => ({ ...item, kind: 'screenshots' as const }));
  const live = result.livePhotos.map((item) => ({ ...item, kind: 'live' as const }));
  const seen = new Set<string>();
  return [...extras, ...shots, ...live].filter((item) => {
    if (!item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function swipeEmptyState(hasResult: boolean, deckCount: number, scanning: boolean): 'scanning' | 'empty' | 'deck' {
  if (scanning && deckCount === 0) return 'scanning';
  if (!hasResult || deckCount === 0) return 'empty';
  return 'deck';
}

export type SwipeScreenMode = 'need-permission' | 'loading' | 'empty' | 'deck';

/**
 * Swipe does not wait on the home clutter scan. A running scan must not trap the
 * screen on a spinner when this screen has already loaded library photos, and a
 * denied permission is not an endless loading state.
 */
export function swipeScreenMode(input: { denied: boolean; loading: boolean; count: number }): SwipeScreenMode {
  if (input.denied) return 'need-permission';
  if (input.loading && input.count === 0) return 'loading';
  if (input.count <= 0) return 'empty';
  return 'deck';
}

/** Prefer a local file URI. `ph://` assets often will not paint until Photos resolves them. */
export function displayUri(assetUri: string, localUri: string | null | undefined): string {
  const local = (localUri ?? '').trim();
  if (local.startsWith('file://')) return local;
  if (local.startsWith('/')) return `file://${local}`;
  return assetUri;
}

export type LibraryAsset = { id: string; uri: string; filename: string };
export type LibraryPage = { assets: LibraryAsset[]; hasNextPage: boolean; endCursor?: string };

export type SwipeStep = { id: string; direction: 'left' | 'right' };
export type SwipeProgress = { cursor: number; reviewIds: string[]; steps: SwipeStep[] };

export function emptySwipeProgress(): SwipeProgress {
  return { cursor: 0, reviewIds: [], steps: [] };
}

export function applySwipe(progress: SwipeProgress, photoId: string, direction: 'left' | 'right'): SwipeProgress {
  return {
    cursor: progress.cursor + 1,
    reviewIds: direction === 'left' ? [...progress.reviewIds, photoId] : progress.reviewIds,
    steps: [...progress.steps, { id: photoId, direction }],
  };
}

export function undoSwipe(progress: SwipeProgress): SwipeProgress {
  const last = progress.steps[progress.steps.length - 1];
  if (!last) return progress;
  return {
    cursor: Math.max(0, progress.cursor - 1),
    reviewIds: last.direction === 'left' ? progress.reviewIds.filter((id, index) => index !== progress.reviewIds.lastIndexOf(last.id)) : progress.reviewIds,
    steps: progress.steps.slice(0, -1),
  };
}

async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      out[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Page the photo library directly so Swipe can start before the clutter scan finishes. */
export async function collectLibraryPhotos(
  client: {
    getPage: (after?: string) => Promise<LibraryPage>;
    localUri?: (id: string) => Promise<string | null | undefined>;
  },
  limit = 60,
): Promise<SwipePhoto[]> {
  const photos: SwipePhoto[] = [];
  let after: string | undefined;
  const seen = new Set<string>();
  while (photos.length < limit) {
    const page = await client.getPage(after);
    const batch = await mapPool(page.assets, 6, async (asset) => {
      const local = client.localUri ? await client.localUri(asset.id) : null;
      return {
        id: asset.id,
        uri: displayUri(asset.uri, local),
        filename: asset.filename || 'Photo',
        size: 0,
        kind: 'screenshots' as const,
      };
    });
    for (const photo of batch) {
      if (!photo.id || seen.has(photo.id) || !photo.uri) continue;
      seen.add(photo.id);
      photos.push(photo);
      if (photos.length >= limit) break;
    }
    if (!page.hasNextPage || !page.endCursor || page.assets.length === 0) break;
    after = page.endCursor;
  }
  return photos;
}
