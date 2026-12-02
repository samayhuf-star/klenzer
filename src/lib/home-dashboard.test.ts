import { CARE_BODY, CARE_TITLE, homeDashboard, HOME_TABS, QUICK_ACTIONS } from './home-dashboard';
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
      showQuickActions: true,
      showTabs: true,
      showScanOverlay: false,
    });
    expect(QUICK_ACTIONS.map((action) => action.label)).toEqual(['Clean', 'Scan', 'Care', 'Shop']);
    expect(HOME_TABS.map((tab) => tab.label)).toEqual(['Home', 'Scan', 'Clean', 'Shop']);

    ui = reduceScanUi(ui, { type: 'progress', generation, progress: { phase: 'measuring', done: 3, total: 20 } });
    ui = reduceScanUi(ui, { type: 'finish', generation, cancelled: true });
    expect(ui.scanning).toBe(false);
    expect(ui.progress).toBeNull();
    expect(shouldKeepScanResult(ui, generation, true)).toBe(false);
    expect(homeDashboard(ui.scanning).showStorageCard).toBe(true);
    expect(homeDashboard(ui.scanning).showQuickActions).toBe(true);
    expect(homeDashboard(ui.scanning).showTabs).toBe(true);
  });

  it('stops paging as soon as the scan is cancelled', () => {
    expect(shouldContinueLibraryPage({ cancelled: true }, true, 10, 60000)).toBe(false);
    expect(shouldContinueLibraryPage({ cancelled: false }, true, 10, 60000)).toBe(true);
    expect(shouldContinueLibraryPage({ cancelled: false }, false, 10, 60000)).toBe(false);
  });

  it('keeps care copy free of medical claims', () => {
    expect(`${CARE_TITLE} ${CARE_BODY}`).not.toMatch(/\b(diagnos|medical|therapy|treatment|doctor|symptom)\b/i);
  });
});
