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
  { id: 'device', label: '100% on-device' },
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
