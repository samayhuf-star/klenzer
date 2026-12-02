import { sheepAssetKey } from './mascot';
import { applySwipe, collectLibraryPhotos, displayUri, emptySwipeProgress, SWIPE_CUES, SWIPE_EMPTY, swipeDeck, swipeEmptyState, swipeScreenMode, undoSwipe } from './swipe-deck';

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

  it('loads library pages itself and does not stay on the scan sheep once photos exist', async () => {
    expect(displayUri('ph://ABC', null)).toBe('ph://ABC');
    expect(displayUri('ph://ABC', 'file:///var/mobile/a.jpg')).toBe('file:///var/mobile/a.jpg');
    expect(displayUri('ph://ABC', '/var/mobile/a.jpg')).toBe('file:///var/mobile/a.jpg');
    expect(swipeScreenMode({ denied: false, loading: true, count: 0 })).toBe('loading');
    expect(swipeScreenMode({ denied: true, loading: true, count: 0 })).toBe('need-permission');
    expect(swipeScreenMode({ denied: false, loading: false, count: 0 })).toBe('empty');
    expect(swipeScreenMode({ denied: false, loading: false, count: 2 })).toBe('deck');

    const pages = [
      { assets: [{ id: '1', uri: 'ph://1', filename: 'one.jpg' }], hasNextPage: true, endCursor: 'p2' },
      { assets: [{ id: '2', uri: 'ph://2', filename: 'two.jpg' }, { id: '1', uri: 'ph://1', filename: 'one.jpg' }], hasNextPage: false },
    ];
    const photos = await collectLibraryPhotos({
      getPage: async (after) => pages[after ? 1 : 0],
      localUri: async (id) => (id === '1' ? 'file:///photos/one.jpg' : null),
    });
    expect(photos.map((item) => item.id)).toEqual(['1', '2']);
    expect(photos[0].uri).toBe('file:///photos/one.jpg');
    expect(photos[1].uri).toBe('ph://2');

    let progress = emptySwipeProgress();
    progress = applySwipe(progress, '1', 'left');
    progress = applySwipe(progress, '2', 'right');
    expect(progress).toMatchObject({ cursor: 2, reviewIds: ['1'] });
    progress = undoSwipe(progress);
    expect(progress).toMatchObject({ cursor: 1, reviewIds: ['1'] });
    progress = undoSwipe(progress);
    expect(progress).toEqual(emptySwipeProgress());
  });
});
