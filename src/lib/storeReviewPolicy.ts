/**
 * When may we ask for an App Store rating? Pure policy (no native imports) so it is unit tested.
 * Rules: only after a real win, never right after a fullscreen ad, 60-day gap, max 3 per rolling year.
 */
export const REVIEW_COOLDOWN_MS = 60 * 24 * 60 * 60 * 1000;
export const REVIEW_MAX_PER_YEAR = 3;
export const REVIEW_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
/** Quiet period after any interstitial / app-open ad. */
export const POST_AD_COOLDOWN_MS = 15 * 60 * 1000;
/** A "clean win": free at least this much, or remove at least this many items. */
export const MIN_WIN_BYTES = 50 * 1e6;
export const MIN_WIN_ITEMS = 5;

export type ReviewInput = {
  now: number;
  history: number[]; // timestamps of past prompts
  lastFullscreenAdAt: number; // 0 if none
  /** True when the ad cooldown must be treated as active regardless of timestamps (ad shown this screen). */
  adShownThisVisit?: boolean;
  freedBytes: number;
  itemsRemoved: number;
};

export type ReviewDecision = { ok: true } | { ok: false; reason: 'no_win' | 'post_ad' | 'cooldown' | 'yearly_cap' };

export function reviewDecision(i: ReviewInput): ReviewDecision {
  if (i.freedBytes < MIN_WIN_BYTES && i.itemsRemoved < MIN_WIN_ITEMS) return { ok: false, reason: 'no_win' };
  if (i.adShownThisVisit) return { ok: false, reason: 'post_ad' };
  if (i.lastFullscreenAdAt && i.now - i.lastFullscreenAdAt < POST_AD_COOLDOWN_MS) return { ok: false, reason: 'post_ad' };
  const recent = i.history.filter((t) => i.now - t < REVIEW_YEAR_MS);
  if (recent.length >= REVIEW_MAX_PER_YEAR) return { ok: false, reason: 'yearly_cap' };
  const last = Math.max(0, ...i.history);
  if (last && i.now - last < REVIEW_COOLDOWN_MS) return { ok: false, reason: 'cooldown' };
  return { ok: true };
}

export function parseHistory(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((n) => typeof n === 'number' && Number.isFinite(n)) : [];
  } catch {
    return [];
  }
}
