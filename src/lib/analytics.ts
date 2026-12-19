import { ensureFirebaseReady, firebaseReadySync } from './firebaseConfig';

/** The 15-event funnel. Names are locked by tests; do not rename without updating dashboards. */
export const FUNNEL_EVENTS = [
  'scan_started',
  'scan_completed',
  'cleanup_completed',
  'gb_freed',
  'quota_hit',
  'paywall_shown',
  'paywall_dismissed',
  'trial_started',
  'purchase_completed',
  'ad_impression',
  'ad_rewarded',
  'streak_day',
  'notification_opened',
  'theme_changed',
  'review_prompted',
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export type AnalyticsEvent = FunnelEvent | 'onboarding_complete' | 'purchase_started';

export type EventParams = Record<string, string | number>;

let ready = false;
let missingLogged = false;

async function analytics() {
  if (!(await ensureFirebaseReady())) {
    if (!missingLogged) {
      missingLogged = true;
      console.log('[klenzer-analytics] Firebase native config missing; events are no-ops. See MISSING_CONFIG.md');
    }
    return null;
  }
  try {
    const { getApp } = await import('@react-native-firebase/app');
    const { getAnalytics } = await import('@react-native-firebase/analytics');
    return getAnalytics(getApp());
  } catch (e) {
    console.log('[klenzer-analytics] module unavailable', e);
    return null;
  }
}

export async function initAnalytics(): Promise<boolean> {
  if (ready) return firebaseReadySync();
  const a = await analytics();
  ready = !!a;
  return ready;
}

export function onboardingStepEvent(step: number): string {
  return `onboarding_step_${step}`;
}

/** Firebase param values must be string | number, names <= 40 chars. Drops anything else. */
export function sanitizeParams(params?: Record<string, string | number | boolean | null | undefined>): EventParams | undefined {
  if (!params) return undefined;
  const out: EventParams = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue;
    // GA4 reserves "items" for an NSArray of item dicts; @react-native-firebase/analytics@27 iOS
    // force-casts params["items"] as! NSArray and aborts with SIGABRT if a scalar is passed.
    const key = k === 'items' ? 'item_count' : k.slice(0, 40);
    out[key] = typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'string' ? v.slice(0, 100) : Number.isFinite(v) ? v : 0;
  }
  return out;
}

export async function logAnalyticsEvent(
  event: AnalyticsEvent | ReturnType<typeof onboardingStepEvent>,
  params?: Record<string, string | number | boolean | null | undefined>,
): Promise<void> {
  try {
    const a = await analytics();
    if (!a) return;
    const { logEvent } = await import('@react-native-firebase/analytics');
    await logEvent(a, event, sanitizeParams(params));
  } catch (e) {
    console.log('[klenzer-analytics] log failed', event, e);
  }
}

// ---- Typed helpers: one per funnel event ------------------------------------------------------

export const track = {
  scanStarted: (source: 'manual' | 'smart_clean' | 'auto' = 'manual') => logAnalyticsEvent('scan_started', { source }),
  scanCompleted: (p: { durationMs: number; photos: number; videos: number; duplicateGroups: number; cacheHits?: number }) =>
    logAnalyticsEvent('scan_completed', { duration_ms: Math.round(p.durationMs), photos: p.photos, videos: p.videos, duplicate_groups: p.duplicateGroups, cache_hits: p.cacheHits ?? 0 }),
  cleanupCompleted: (p: { items: number; bytes: number; mode: 'delete' | 'convert' }) =>
    logAnalyticsEvent('cleanup_completed', { item_count: p.items, bytes: p.bytes, mode: p.mode }),
  gbFreed: (bytes: number) => logAnalyticsEvent('gb_freed', { value: Math.round((bytes / 1e9) * 1000) / 1000, bytes }),
  quotaHit: (placement: string, blocked: number) => logAnalyticsEvent('quota_hit', { placement, blocked }),
  paywallShown: (placement: string, loadMs?: number) => logAnalyticsEvent('paywall_shown', { placement, load_ms: loadMs ?? 0 }),
  paywallDismissed: (placement: string, dwellMs: number) => logAnalyticsEvent('paywall_dismissed', { placement, dwell_ms: Math.round(dwellMs) }),
  trialStarted: (productId: string, placement: string, trialDays: number) => logAnalyticsEvent('trial_started', { product_id: productId, placement, trial_days: trialDays }),
  purchaseCompleted: (productId: string, placement: string) => logAnalyticsEvent('purchase_completed', { product_id: productId, placement }),
  adImpression: (format: 'banner' | 'interstitial' | 'rewarded' | 'native' | 'app_open', placement = '') => logAnalyticsEvent('ad_impression', { ad_format: format, placement }),
  adRewarded: (rewardType = 'convert', amount = 1) => logAnalyticsEvent('ad_rewarded', { reward_type: rewardType, amount }),
  streakDay: (streak: number, best: number) => logAnalyticsEvent('streak_day', { streak, best }),
  notificationOpened: (kind: string, channel: 'local' | 'push') => logAnalyticsEvent('notification_opened', { kind, channel }),
  themeChanged: (themeId: string) => logAnalyticsEvent('theme_changed', { theme: themeId }),
  reviewPrompted: (trigger: string) => logAnalyticsEvent('review_prompted', { trigger }),
};
