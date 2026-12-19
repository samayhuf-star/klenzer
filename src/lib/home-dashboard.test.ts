import { DOCK_ITEMS, homeCounts, homeDashboard, photoSubtitle } from './home-dashboard';
import { idleScanUi, reduceScanUi, shouldContinueLibraryPage, shouldKeepScanResult } from './scan-session';

describe('cancel scan restores the home dashboard', () => {
  it('clears the scan immediately and ignores the walk that is still finishing', () => {
    let ui = reduceScanUi(idleScanUi(), { type: 'start' });
    const generation = ui.generation;
    ui = reduceScanUi(ui, { type: 'progress', generation, progress: { phase: 'reading', done: 40, total: 800 } });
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

    ui = reduceScanUi(ui, { type: 'progress', generation, progress: { phase: 'measuring', done: 3, total: 20 } });
    ui = reduceScanUi(ui, { type: 'finish', generation, cancelled: true });
    expect(ui.scanning).toBe(false);
    expect(ui.progress).toBeNull();
    expect(shouldKeepScanResult(ui, generation, true)).toBe(false);
    expect(homeDashboard(ui.scanning).showStorageCard).toBe(true);
    expect(homeDashboard(ui.scanning).showSummary).toBe(true);
    expect(homeDashboard(ui.scanning).showDock).toBe(true);
  });

  it('stops paging as soon as the scan is cancelled', () => {
    expect(shouldContinueLibraryPage({ cancelled: true }, true, 10, 60000)).toBe(false);
    expect(shouldContinueLibraryPage({ cancelled: false }, true, 10, 60000)).toBe(true);
    expect(shouldContinueLibraryPage({ cancelled: false }, false, 10, 60000)).toBe(false);
  });

  it('invites a scan instead of showing zeros before the first scan', () => {
    const c = homeCounts({ scanned: false, duplicatePhotos: 0, largeVideos: 0, screenshots: 0, reclaimBytes: 0 });
    expect(c.scanned).toBe(false);
    expect(photoSubtitle(c)).toBe('Tap to scan');
    expect(photoSubtitle({ ...c, scanned: true })).toBe('All clear');
    expect(photoSubtitle({ ...c, scanned: true, duplicatePhotos: 12, screenshots: 3 })).toBe('15 to review');
  });
});
