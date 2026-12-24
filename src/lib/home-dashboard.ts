/** Home chrome that must stay available when a scan is cancelled, plus pure builders for the split-hero numbers. */
import { formatBytes } from './format';
import type { CategoryLiveStats } from './scan-session';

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

/** Subtitle under Photo Cleanup card. Shows live count + % while scanning, or final review count. */
export function photoSubtitle(c: HomeCounts, live?: CategoryLiveStats | null): string {
  if (live) {
    const found = live.duplicates + live.screenshots;
    return found > 0
      ? `${n(found)} found · ${live.photosPct}%`
      : `${n(live.photos)} photos · ${live.photosPct}%`;
  }
  if (!c.scanned) return 'Tap to scan';
  const total = c.duplicatePhotos + c.screenshots;
  return total ? `${n(total)} to review` : 'All clear';
}

/** Size line for a card or row. Empty while scanning (sizes are still being read) and when nothing was measured. */
export function sizeLabel(bytes: number, scanning: boolean): string | undefined {
  return !scanning && bytes > 0 ? formatBytes(bytes) : undefined;
}

export function videoSubtitle(c: HomeCounts, live?: CategoryLiveStats | null): string {
  if (live) {
    return live.largeVideos > 0
      ? `${n(live.largeVideos)} large · ${live.videosPct}%`
      : `${n(live.videos)} videos · ${live.videosPct}%`;
  }
  if (!c.scanned) return 'Tap to scan';
  return c.largeVideos ? `${n(c.largeVideos)} to review` : 'All clear';
}

export function contactSubtitle(duplicateContacts: number | null, live?: CategoryLiveStats | null): string {
  if (live && live.contactsPct > 0 && live.contactsPct < 100) {
    return `${n(live.duplicateContacts)} found · ${live.contactsPct}%`;
  }
  if (duplicateContacts === null) return 'Find & merge duplicates';
  return duplicateContacts > 0 ? `${n(duplicateContacts)} duplicates` : 'All clear';
}

export function aiSubtitle(c: HomeCounts, live?: CategoryLiveStats | null): string {
  if (live) {
    return live.screenshots > 0
      ? `${n(live.screenshots)} screenshots · ${live.screenshotsPct}%`
      : `Scanning · ${live.screenshotsPct}%`;
  }
  if (c.scanned && c.screenshots > 0) return `${n(c.screenshots)} screenshots`;
  return AI_SUBTITLE;
}

export function liveCountLabel(count: number, pct: number, scanning: boolean, scanned: boolean): string {
  if (scanning) return `${n(count)} · ${pct}%`;
  if (!scanned) return '--';
  return n(count);
}

export const CONTACT_SUBTITLE = 'Find & merge duplicates';
export const AI_SUBTITLE = 'Clean photos with AI';
