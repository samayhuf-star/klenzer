import { findDuplicates, pass1Groups } from './dupPipeline';
import { HashCache } from './hashCache';
import { parseSummary } from './scanCacheCore';
import { computeOverallPct, emptyLiveStats, idleScanUi, isScanLocked, reduceScanUi, releaseScanLock, tryAcquireScanLock } from './scan-session';
import { estimateVideoBytes, LARGE_VIDEO_BYTES } from './videoMetrics';

describe('CC-19 regressions: iCloud duplicates, large videos, monotonic 4-phase scan, and persistence', () => {
  it('detects iCloud-optimized duplicate photos (size === 0) instead of dropping them to 0', async () => {
    const t0 = 1_730_000_000_000;
    const photos = [
      { id: 'ic1', width: 4032, height: 3024, creationTime: t0, size: 0 },
      { id: 'ic2', width: 4032, height: 3024, creationTime: t0 + 400, size: 0 },
      { id: 'ic3', width: 4032, height: 3024, creationTime: t0 + 90_000, size: 0 }, // separate shot
    ];
    const p1 = pass1Groups(photos);
    expect(p1).toHaveLength(1);
    expect(p1[0].map((x) => x.id).sort()).toEqual(['ic1', 'ic2']);

    const { groups } = await findDuplicates(photos, {
      hasher: async () => null,
      cache: new HashCache(null),
    });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(2);
  });

  it('estimates iCloud-only video sizes conservatively so large videos are not dropped to 0', () => {
    // 20s 4K video (~90 MB) -> flagged as large video (>= 25 MB)
    const fourK = estimateVideoBytes(3840, 2160, 20);
    expect(fourK).toBeGreaterThanOrEqual(LARGE_VIDEO_BYTES);
    // 30s 1080p video (~54 MB) -> flagged as large video
    const hd = estimateVideoBytes(1920, 1080, 30);
    expect(hd).toBeGreaterThanOrEqual(LARGE_VIDEO_BYTES);
    // 5s 720p clip (~4.5 MB) -> NOT flagged as large video
    const shortClip = estimateVideoBytes(1280, 720, 5);
    expect(shortClip).toBeLessThan(LARGE_VIDEO_BYTES);
    expect(estimateVideoBytes(1920, 1080, 0)).toBe(0);
  });

  it('never bounces backward or resets to 0% across all 4 scan phases', () => {
    let ui = reduceScanUi(idleScanUi(), { type: 'start' });
    const gen = ui.generation;
    const sequence: ['reading' | 'grouping' | 'measuring' | 'comparing', number, number][] = [
      ['reading', 400, 31208],
      ['reading', 12000, 31208],
      ['reading', 26839, 31208],
      ['grouping', 0, 31208],
      ['grouping', 31208, 31208],
      ['measuring', 0, 12549],
      ['measuring', 21, 12549],
      ['measuring', 6000, 12549],
      ['measuring', 12549, 12549],
      ['comparing', 0, 800],
      ['comparing', 800, 800],
    ];
    let prev = 0;
    for (const [phase, done, total] of sequence) {
      const pct = computeOverallPct(phase, done, total, prev);
      expect(pct).toBeGreaterThanOrEqual(prev);
      ui = reduceScanUi(ui, {
        type: 'progress',
        generation: gen,
        progress: { phase, done, total, overallPct: pct, live: emptyLiveStats() },
      });
      expect(ui.progress!.overallPct).toBeGreaterThanOrEqual(prev);
      prev = ui.progress!.overallPct;
    }
    expect(prev).toBe(100);
  });

  it('enforces single-flight scan mutex across concurrent callers', () => {
    releaseScanLock();
    expect(isScanLocked()).toBe(false);
    expect(tryAcquireScanLock()).toBe(true);
    expect(isScanLocked()).toBe(true);
    expect(tryAcquireScanLock()).toBe(false);
    releaseScanLock();
    expect(isScanLocked()).toBe(false);
  });

  it('persists and hydrates complete scan summary including largeVideoBytes and duplicateContacts', () => {
    const raw = JSON.stringify({
      scannedAt: 1734700000000,
      photoCount: 30000,
      videoCount: 1208,
      duplicatePhotos: 412,
      largeVideos: 28,
      screenshots: 2056,
      reclaimBytes: 8_400_000_000,
      largeVideoBytes: 4_200_000_000,
      duplicateContacts: 14,
    });
    const parsed = parseSummary(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.duplicatePhotos).toBe(412);
    expect(parsed!.largeVideos).toBe(28);
    expect(parsed!.largeVideoBytes).toBe(4_200_000_000);
    expect(parsed!.duplicateContacts).toBe(14);

    // Backward compatible with older cached summaries lacking largeVideoBytes / duplicateContacts
    const legacy = parseSummary(
      JSON.stringify({
        scannedAt: 1734700000000,
        photoCount: 100,
        videoCount: 10,
        duplicatePhotos: 5,
        largeVideos: 2,
        screenshots: 12,
        reclaimBytes: 500_000_000,
      }),
    );
    expect(legacy).not.toBeNull();
    expect(legacy!.largeVideoBytes).toBe(0);
    expect(legacy!.duplicateContacts).toBeUndefined();
  });
});
