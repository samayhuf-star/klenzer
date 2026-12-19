/** Home chrome that must stay available when a scan is cancelled, plus pure builders for the split-hero numbers. */
import { formatBytes } from './format';

export const DOCK_ITEMS = [
  { id: 'clean', label: 'Clean', icon: 'sparkles' },
  { id: 'swipe', label: 'Swipe', icon: 'albums' },
  { id: 'vault', label: 'Vault', icon: 'lock-closed' },
] as const;

export type DockId = (typeof DOCK_ITEMS)[number]['id'];

export type HomeChrome = {
  showStorageCard: boolean;
  showSummary: boolean;
  showCategories: boolean;
  showDock: boolean;
  showScanOverlay: boolean;
};

/**
 * The hero, categories and dock stay mounted.
 * The scan panel is the only piece that depends on the scan flag.
 */
export function homeDashboard(scanning: boolean): HomeChrome {
  return {
    showStorageCard: true,
    showSummary: true,
    showCategories: true,
    showDock: true,
    showScanOverlay: scanning,
  };
}

export type HomeCounts = {
  scanned: boolean;
  duplicatePhotos: number;
  largeVideos: number;
  screenshots: number;
  reclaimBytes: number;
};

/** Plain numbers only, so this module stays free of native imports. The caller reads them off the scan result. */
export function homeCounts(input: { scanned: boolean; duplicatePhotos: number; largeVideos: number; screenshots: number; reclaimBytes: number }): HomeCounts {
  return input.scanned ? { ...input } : { scanned: false, duplicatePhotos: 0, largeVideos: 0, screenshots: 0, reclaimBytes: 0 };
}

const n = (v: number) => v.toLocaleString('en-US');

/** Subtitle under a category card. Before the first scan it invites a scan rather than showing zeros. */
export function photoSubtitle(c: HomeCounts): string {
  if (!c.scanned) return 'Tap to scan';
  const total = c.duplicatePhotos + c.screenshots;
  return total ? `${n(total)} to review` : 'All clear';
}

export function videoSubtitle(c: HomeCounts, videoBytes: number): string {
  if (!c.scanned) return 'Tap to scan';
  return c.largeVideos ? `${n(c.largeVideos)} · ${formatBytes(videoBytes)}` : 'All clear';
}

export const CONTACT_SUBTITLE = 'Coming soon';
export const AI_SUBTITLE = 'Clean photos with AI';
