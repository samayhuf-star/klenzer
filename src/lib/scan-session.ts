export type ScanPhase = 'reading' | 'grouping' | 'measuring' | 'comparing';
export type ScanStatus = 'idle' | 'scanning' | 'complete' | 'error';

export type CategoryLiveStats = {
  photos: number;
  videos: number;
  duplicates: number;
  screenshots: number;
  largeVideos: number;
  duplicateContacts: number;
  photosPct: number;
  videosPct: number;
  duplicatesPct: number;
  screenshotsPct: number;
  contactsPct: number;
  reclaimBytes: number;
};

export type ScanProgress = {
  phase: ScanPhase;
  done: number;
  total: number;
  /** Monotonic 0..100 overall scan progress across all phases. */
  overallPct: number;
  /** Real-time per-category counts and completion percentages. */
  live: CategoryLiveStats;
};

/** What Home is allowed to show while a scan is running or after it is cancelled. */
export type ScanUi = {
  generation: number;
  status: ScanStatus;
  scanning: boolean;
  progress: ScanProgress | null;
  error: string | null;
};

export type ScanEvent =
  | { type: 'start' }
  | { type: 'progress'; generation: number; progress: ScanProgress }
  | { type: 'cancel' }
  | { type: 'finish'; generation: number; cancelled: boolean; error?: string | null };

export const emptyLiveStats = (): CategoryLiveStats => ({
  photos: 0,
  videos: 0,
  duplicates: 0,
  screenshots: 0,
  largeVideos: 0,
  duplicateContacts: 0,
  photosPct: 0,
  videosPct: 0,
  duplicatesPct: 0,
  screenshotsPct: 0,
  contactsPct: 0,
  reclaimBytes: 0,
});

export const idleScanUi = (): ScanUi => ({
  generation: 0,
  status: 'idle',
  scanning: false,
  progress: null,
  error: null,
});

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(v) ? v : 0)));

/**
 * Strictly monotonic overall percentage across all 4 scan phases:
 * - reading (indexing assets): 0..40%
 * - grouping (analyzing categories & duplicate clusters): 40..55%
 * - measuring (measuring file sizes): 55..90%
 * - comparing (verifying duplicates & finalizing): 90..100%
 * Never decreases within a scan run, even if iOS totalCount differs from paged count.
 */
export function computeOverallPct(phase: ScanPhase, done: number, total: number, prevPct = 0): number {
  const ratio = total > 0 ? clamp01(done / total) : phase === 'reading' ? 0 : 1;
  let raw = 0;
  if (phase === 'reading') raw = ratio * 40;
  else if (phase === 'grouping') raw = 40 + ratio * 15;
  else if (phase === 'measuring') raw = 55 + ratio * 35;
  else raw = 90 + ratio * 10;
  return Math.max(clampPct(prevPct), clampPct(raw));
}

function mergeMonotonicProgress(prev: ScanProgress | null, next: ScanProgress): ScanProgress {
  if (!prev) {
    return {
      ...next,
      overallPct: clampPct(next.overallPct),
      live: {
        ...next.live,
        photosPct: clampPct(next.live.photosPct),
        videosPct: clampPct(next.live.videosPct),
        duplicatesPct: clampPct(next.live.duplicatesPct),
        screenshotsPct: clampPct(next.live.screenshotsPct),
        contactsPct: clampPct(next.live.contactsPct),
      },
    };
  }
  return {
    ...next,
    overallPct: Math.max(prev.overallPct, clampPct(next.overallPct)),
    live: {
      photos: Math.max(prev.live.photos, next.live.photos),
      videos: Math.max(prev.live.videos, next.live.videos),
      duplicates: next.live.duplicates,
      screenshots: Math.max(prev.live.screenshots, next.live.screenshots),
      largeVideos: Math.max(prev.live.largeVideos, next.live.largeVideos),
      duplicateContacts: Math.max(prev.live.duplicateContacts, next.live.duplicateContacts),
      photosPct: Math.max(prev.live.photosPct, clampPct(next.live.photosPct)),
      videosPct: Math.max(prev.live.videosPct, clampPct(next.live.videosPct)),
      duplicatesPct: Math.max(prev.live.duplicatesPct, clampPct(next.live.duplicatesPct)),
      screenshotsPct: Math.max(prev.live.screenshotsPct, clampPct(next.live.screenshotsPct)),
      contactsPct: Math.max(prev.live.contactsPct, clampPct(next.live.contactsPct)),
      reclaimBytes: Math.max(prev.live.reclaimBytes, next.live.reclaimBytes),
    },
  };
}

/**
 * Monotonic scan state machine.
 * - `start` while already scanning is a NO-OP so concurrent triggers, tab switches, or taps never reset an active scan.
 * - `progress` clamps overall and per-category percentages monotonically.
 * - `cancel` bumps generation and clears `scanning` immediately so an in-flight native walk cannot paint stale updates.
 * - `finish` transitions cleanly to `complete` (or `error` / `idle` if cancelled).
 */
export function reduceScanUi(ui: ScanUi, event: ScanEvent): ScanUi {
  switch (event.type) {
    case 'start':
      if (ui.scanning) return ui;
      return {
        generation: ui.generation + 1,
        status: 'scanning',
        scanning: true,
        progress: {
          phase: 'reading',
          done: 0,
          total: 0,
          overallPct: 0,
          live: emptyLiveStats(),
        },
        error: null,
      };
    case 'progress':
      if (event.generation !== ui.generation || !ui.scanning) return ui;
      return {
        ...ui,
        progress: mergeMonotonicProgress(ui.progress, event.progress),
      };
    case 'cancel':
      return {
        generation: ui.generation + 1,
        status: 'idle',
        scanning: false,
        progress: null,
        error: null,
      };
    case 'finish':
      if (event.generation !== ui.generation) return ui;
      return {
        ...ui,
        status: event.cancelled ? 'idle' : event.error ? 'error' : 'complete',
        scanning: false,
        progress: null,
        error: event.error ?? null,
      };
    default:
      return ui;
  }
}

/** Keep paging only while the person has not cancelled and there is more library left. */
export function shouldContinueLibraryPage(
  signal: { cancelled: boolean },
  hasNextPage: boolean,
  read: number,
  max: number,
): boolean {
  return hasNextPage && !signal.cancelled && read < max;
}

/** True only for the scan the person is still waiting on. */
export function shouldKeepScanResult(ui: ScanUi, generation: number, cancelled: boolean): boolean {
  return !cancelled && ui.generation === generation && ui.scanning;
}

let activeScanLocked = false;

export function isScanLocked(): boolean {
  return activeScanLocked;
}

export function tryAcquireScanLock(): boolean {
  if (activeScanLocked) return false;
  activeScanLocked = true;
  return true;
}

export function releaseScanLock(): void {
  activeScanLocked = false;
}
