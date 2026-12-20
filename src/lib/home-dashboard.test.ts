import { aiSubtitle, contactSubtitle, DOCK_ITEMS, homeCounts, homeDashboard, liveCountLabel, photoSubtitle, videoSubtitle } from './home-dashboard';
import { computeOverallPct, emptyLiveStats, idleScanUi, reduceScanUi, shouldContinueLibraryPage, shouldKeepScanResult } from './scan-session';

describe('scan state machine & live home dashboard', () => {
  it('clears the scan immediately and ignores the walk that is still finishing', () => {
    let ui = reduceScanUi(idleScanUi(), { type: 'start' });
    const generation = ui.generation;
    ui = reduceScanUi(ui, {
      type: 'progress',
      generation,
      progress: { phase: 'reading', done: 40, total: 800, overallPct: 2, live: emptyLiveStats() },
    });
    expect(ui.scanning).toBe(true);
    expect(homeDashboard(ui.scanning).showScanOverlay).toBe(true);

    ui = reduceScanUi(ui, { type: 'cancel' });
    const home = homeDashboard(ui.scanning);
    expect(ui.scanning).toBe(false);
    expect(ui.progress).toBeNull();
    expect(home).toEqual({
      showStorageCard: true,
      showSummary: true,
      showCategories: true,
      showDock: true,
      showScanOverlay: false,
    });
    expect(DOCK_ITEMS.map((item) => item.label)).toEqual(['Clean', 'Swipe', 'Vault']);

    ui = reduceScanUi(ui, {
      type: 'progress',
      generation,
      progress: { phase: 'measuring', done: 3, total: 20, overallPct: 45, live: emptyLiveStats() },
    });
    ui = reduceScanUi(ui, { type: 'finish', generation, cancelled: true });
    expect(ui.scanning).toBe(false);
    expect(ui.progress).toBeNull();
    expect(shouldKeepScanResult(ui, generation, true)).toBe(false);
  });

  it('ignores concurrent start events while a scan is already running (prevents tab/tap resets & infinite loops)', () => {
    let ui = reduceScanUi(idleScanUi(), { type: 'start' });
    const gen1 = ui.generation;
    ui = reduceScanUi(ui, {
      type: 'progress',
      generation: gen1,
      progress: {
        phase: 'measuring',
        done: 500,
        total: 1000,
        overallPct: 58,
        live: { ...emptyLiveStats(), photos: 31208, photosPct: 60 },
      },
    });

    // Second start while scanning MUST be a no-op (generation and progress unchanged).
    const afterDuplicateStart = reduceScanUi(ui, { type: 'start' });
    expect(afterDuplicateStart).toBe(ui);
    expect(afterDuplicateStart.generation).toBe(gen1);
    expect(afterDuplicateStart.progress?.overallPct).toBe(58);
    expect(afterDuplicateStart.progress?.live.photos).toBe(31208);
  });

  it('keeps overallPct and per-category percentages strictly monotonic 0 -> 100 across phases', () => {
    let ui = reduceScanUi(idleScanUi(), { type: 'start' });
    const gen = ui.generation;

    // Reading reaches 86% of totalCount (overall ~34%)
    const p1 = computeOverallPct('reading', 26839, 31208, 0);
    ui = reduceScanUi(ui, {
      type: 'progress',
      generation: gen,
      progress: {
        phase: 'reading',
        done: 26839,
        total: 31208,
        overallPct: p1,
        live: { ...emptyLiveStats(), photos: 25000, videos: 1839, photosPct: 39, videosPct: 39 },
      },
    });
    expect(ui.progress?.overallPct).toBe(34);

    // Grouping starts at 40% -> Measuring starts at 55% -> NEVER drops back to 0!
    const pGroup = computeOverallPct('grouping', 0, 31208, ui.progress!.overallPct);
    expect(pGroup).toBe(40);
    const p2 = computeOverallPct('measuring', 0, 12549, pGroup);
    expect(p2).toBe(55);
    ui = reduceScanUi(ui, {
      type: 'progress',
      generation: gen,
      progress: {
        phase: 'measuring',
        done: 0,
        total: 12549,
        overallPct: p2,
        live: { ...emptyLiveStats(), photos: 25000, videos: 1839, photosPct: 55, videosPct: 50 },
      },
    });
    expect(ui.progress?.overallPct).toBe(55);

    // Even if an out-of-order lower pct arrives (e.g. 13% -> 4%), reducer clamps monotonically.
    ui = reduceScanUi(ui, {
      type: 'progress',
      generation: gen,
      progress: {
        phase: 'measuring',
        done: 10,
        total: 12549,
        overallPct: 12,
        live: { ...emptyLiveStats(), photos: 100, photosPct: 10 },
      },
    });
    expect(ui.progress?.overallPct).toBe(55);
    expect(ui.progress?.live.photos).toBe(25000);
    expect(ui.progress?.live.photosPct).toBe(55);

    // Comparing completes at 100%
    const p3 = computeOverallPct('comparing', 500, 500, ui.progress!.overallPct);
    expect(p3).toBe(100);
    ui = reduceScanUi(ui, { type: 'finish', generation: gen, cancelled: false });
    expect(ui.status).toBe('complete');
    expect(ui.scanning).toBe(false);
  });

  it('stops paging as soon as the scan is cancelled', () => {
    expect(shouldContinueLibraryPage({ cancelled: true }, true, 10, 60000)).toBe(false);
    expect(shouldContinueLibraryPage({ cancelled: false }, true, 10, 60000)).toBe(true);
    expect(shouldContinueLibraryPage({ cancelled: false }, false, 10, 60000)).toBe(false);
  });

  it('formats live per-category counts and percentages while scanning', () => {
    const c = homeCounts({ scanned: false, duplicatePhotos: 0, largeVideos: 0, screenshots: 0, reclaimBytes: 0 });
    expect(photoSubtitle(c)).toBe('Tap to scan');
    expect(photoSubtitle({ ...c, scanned: true })).toBe('All clear');
    expect(photoSubtitle({ ...c, scanned: true, duplicatePhotos: 12, screenshots: 3 })).toBe('15 to review');

    const live = {
      ...emptyLiveStats(),
      photos: 1240,
      videos: 88,
      duplicates: 42,
      screenshots: 18,
      largeVideos: 5,
      photosPct: 62,
      videosPct: 74,
      duplicatesPct: 50,
      screenshotsPct: 80,
      contactsPct: 50,
      duplicateContacts: 4,
    };
    expect(photoSubtitle(c, live)).toBe('60 found · 62%');
    expect(videoSubtitle(c, 0, live)).toBe('5 large · 74%');
    expect(contactSubtitle(null, live)).toBe('4 found · 50%');
    expect(aiSubtitle(c, live)).toBe('18 screenshots · 80%');
    expect(liveCountLabel(42, 50, true, false)).toBe('42 · 50%');
    expect(liveCountLabel(42, 100, false, true)).toBe('42');
    expect(liveCountLabel(0, 0, false, false)).toBe('--');
  });
});
