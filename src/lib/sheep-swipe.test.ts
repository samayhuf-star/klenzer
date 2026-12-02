import { sheepAssetKey } from './mascot';
import { SWIPE_CUES, SWIPE_EMPTY, swipeDeck, swipeEmptyState } from './swipe-deck';

describe('illustrated sheep assets', () => {
  it('maps every mood onto the three PNGs', () => {
    expect(sheepAssetKey('light')).toBe('happy');
    expect(sheepAssetKey('happy')).toBe('happy');
    expect(sheepAssetKey('celebrating')).toBe('happy');
    expect(sheepAssetKey('calm')).toBe('calm');
    expect(sheepAssetKey('normal')).toBe('calm');
    expect(sheepAssetKey('scanning')).toBe('calm');
    expect(sheepAssetKey('heavy')).toBe('heavy');
    expect(sheepAssetKey('stressed')).toBe('heavy');
    expect(sheepAssetKey('cluttered')).toBe('heavy');
  });
});

describe('swipe empty state', () => {
  const photo = { id: 'a', uri: 'file://a', filename: 'a.jpg', size: 10 };

  it('asks for a scan before there is a deck', () => {
    expect(swipeDeck(null)).toEqual([]);
    expect(swipeEmptyState(false, 0, false)).toBe('empty');
    expect(swipeEmptyState(true, 0, false)).toBe('empty');
    expect(swipeEmptyState(false, 0, true)).toBe('scanning');
    expect(SWIPE_EMPTY.cta).toBe('Scan Photos to Start');
    expect(SWIPE_CUES.map((cue) => cue.label)).toEqual(['Swipe left to review', 'Swipe right to keep', '100% on-device']);
    expect(`${SWIPE_EMPTY.title} ${SWIPE_EMPTY.body}`).not.toMatch(/\b(diagnos|medical|therapy|treatment|doctor|\bAI\b)\b/i);
  });

  it('builds a deck from duplicate extras, screenshots, and Live Photos', () => {
    const deck = swipeDeck({
      duplicates: [{ items: [photo, { ...photo, id: 'b', uri: 'file://b' }] }],
      screenshots: [{ ...photo, id: 'c', uri: 'file://c' }],
      livePhotos: [{ ...photo, id: 'd', uri: 'file://d' }],
    });
    expect(deck.map((item) => item.id)).toEqual(['b', 'c', 'd']);
    expect(swipeEmptyState(true, deck.length, false)).toBe('deck');
  });
});
