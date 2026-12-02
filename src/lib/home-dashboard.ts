/** Home chrome that must stay available when a scan is cancelled. */

export const QUICK_ACTIONS = [
  { id: 'clean', label: 'Clean' },
  { id: 'scan', label: 'Scan' },
  { id: 'care', label: 'Care' },
  { id: 'shop', label: 'Shop' },
] as const;

export const HOME_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'scan', label: 'Scan' },
  { id: 'clean', label: 'Clean' },
  { id: 'shop', label: 'Shop' },
] as const;

export const CARE_TITLE = 'Care for this phone';
export const CARE_BODY = 'A light nudge to tidy. Photos stay on this phone, and nothing is deleted until you confirm.';

export type HomeChrome = {
  showStorageCard: boolean;
  showQuickActions: boolean;
  showTabs: boolean;
  showScanOverlay: boolean;
};

/**
 * The storage card, quick actions, and bottom tabs stay mounted.
 * The scan panel is the only piece that depends on the scan flag.
 */
export function homeDashboard(scanning: boolean): HomeChrome {
  return {
    showStorageCard: true,
    showQuickActions: true,
    showTabs: true,
    showScanOverlay: scanning,
  };
}
