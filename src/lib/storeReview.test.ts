import { MIN_WIN_BYTES, POST_AD_COOLDOWN_MS, REVIEW_COOLDOWN_MS, reviewDecision } from './storeReviewPolicy';

const NOW = 1_800_000_000_000;
const win = { freedBytes: 200 * 1e6, itemsRemoved: 40 };
const base = { now: NOW, history: [], lastFullscreenAdAt: 0, ...win };

describe('store review throttle', () => {
  it('asks after a clean win', () => {
    expect(reviewDecision(base)).toEqual({ ok: true });
  });
  it('never asks without a real win', () => {
    expect(reviewDecision({ ...base, freedBytes: MIN_WIN_BYTES - 1, itemsRemoved: 2 })).toEqual({ ok: false, reason: 'no_win' });
    expect(reviewDecision({ ...base, freedBytes: 0, itemsRemoved: 0 })).toEqual({ ok: false, reason: 'no_win' });
  });
  it('never asks right after an interstitial (shown this visit or within the cooldown)', () => {
    expect(reviewDecision({ ...base, adShownThisVisit: true })).toEqual({ ok: false, reason: 'post_ad' });
    expect(reviewDecision({ ...base, lastFullscreenAdAt: NOW - 60_000 })).toEqual({ ok: false, reason: 'post_ad' });
    expect(reviewDecision({ ...base, lastFullscreenAdAt: NOW - POST_AD_COOLDOWN_MS - 1 })).toEqual({ ok: true });
  });
  it('enforces a 60-day cooldown and max 3 per rolling year', () => {
    expect(reviewDecision({ ...base, history: [NOW - 59 * 86400000] })).toEqual({ ok: false, reason: 'cooldown' });
    expect(reviewDecision({ ...base, history: [NOW - REVIEW_COOLDOWN_MS - 1000] })).toEqual({ ok: true });
    const three = [NOW - 300 * 86400000, NOW - 200 * 86400000, NOW - 100 * 86400000];
    expect(reviewDecision({ ...base, history: three })).toEqual({ ok: false, reason: 'yearly_cap' });
    // The oldest prompt ages out of the rolling year.
    expect(reviewDecision({ ...base, history: [NOW - 400 * 86400000, NOW - 200 * 86400000, NOW - 100 * 86400000] })).toEqual({ ok: true });
  });
});
