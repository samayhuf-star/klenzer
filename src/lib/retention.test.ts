import { FUNNEL_EVENTS, sanitizeParams } from './analytics';
import { planReminders, retentionTags, STORAGE_ALERT_RATIO } from './reminderPlan';
import { smartCleanGate as paywallTrigger } from './paywallTrigger';
import { parseWinback, WINBACK_DEFAULTS, winbackEligible } from './winback';
import { doneToday, emptyStreak, parseStreak, recordCleanupDay, todaysNewClutter, visibleStreak } from './streak';

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } }));

const day = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe('analytics funnel', () => {
  it('locks the 15 funnel events', () => {
    expect([...FUNNEL_EVENTS]).toEqual([
      'scan_started', 'scan_completed', 'cleanup_completed', 'gb_freed', 'quota_hit', 'paywall_shown', 'paywall_dismissed',
      'trial_started', 'purchase_completed', 'ad_impression', 'ad_rewarded', 'streak_day', 'notification_opened', 'theme_changed', 'review_prompted',
    ]);
    expect(FUNNEL_EVENTS).toHaveLength(15);
  });
  it('sanitizes params to Firebase-safe values', () => {
    expect(sanitizeParams({ a: 1, b: 'x', c: true, d: undefined, e: null, f: NaN })).toEqual({ a: 1, b: 'x', c: 1, f: 0 });
  });
  it('never passes scalar "items" to Firebase Analytics (avoids RNFBAnalytics iOS NSArray force-cast crash)', () => {
    const out = sanitizeParams({ items: 12, bytes: 4096, mode: 'delete' });
    expect(out).toEqual({ item_count: 12, bytes: 4096, mode: 'delete' });
    expect(out).not.toHaveProperty('items');
  });
});

describe('daily streak', () => {
  it('increments once per day and resets after a gap', () => {
    let s = emptyStreak();
    let r = recordCleanupDay(s, day(2026, 12, 1));
    expect(r.incremented).toBe(true);
    expect(r.state.current).toBe(1);
    s = r.state;
    expect(recordCleanupDay(s, day(2026, 12, 1, 20)).incremented).toBe(false);
    r = recordCleanupDay(s, day(2026, 12, 2));
    expect(r.state.current).toBe(2);
    s = r.state;
    expect(doneToday(s, day(2026, 12, 2))).toBe(true);
    expect(visibleStreak(s, day(2026, 12, 3))).toBe(2); // still alive until the end of tomorrow
    expect(visibleStreak(s, day(2026, 12, 4))).toBe(0); // missed a day
    r = recordCleanupDay(s, day(2026, 12, 5));
    expect(r.state.current).toBe(1);
    expect(r.state.best).toBe(2);
  });
  it('survives month boundaries and bad storage', () => {
    const a = recordCleanupDay(emptyStreak(), day(2026, 12, 31)).state;
    expect(recordCleanupDay(a, day(2027, 1, 1)).state.current).toBe(2);
    expect(parseStreak('garbage')).toEqual(emptyStreak());
  });
});

describe("today's new clutter", () => {
  it('counts only items created today', () => {
    const now = day(2026, 12, 19, 15);
    const today = day(2026, 12, 19, 9).getTime();
    const old = day(2026, 12, 10).getTime();
    const mk = (creationTime: number, size = 1000) => ({ id: String(creationTime + size), uri: '', filename: '', width: 1, height: 1, creationTime, duration: 0, size, isVideo: false });
    const r = todaysNewClutter(
      { scannedAt: 0, photoCount: 0, videoCount: 0, duplicates: [{ key: 'k', items: [mk(old, 9), mk(today, 8)] }], screenshots: [mk(today, 1), mk(old, 2)], largeVideos: [mk(today, 5000)], livePhotos: [] },
      now,
    );
    expect(r).toMatchObject({ screenshots: 1, duplicates: 1, videos: 1, total: 3, bytes: 1 + 8 + 5000 });
    expect(todaysNewClutter(null, now).total).toBe(0);
  });
});

describe('rolling reminder plan (no 3-day cliff)', () => {
  const now = day(2026, 12, 19, 8);
  const fmt = (n: number) => `${n}B`;
  it('always includes repeating daily + weekly triggers that never expire', () => {
    const p = planReminders({ now, fmtBytes: fmt });
    expect(p.find((s) => s.trigger === 'daily')).toBeTruthy();
    expect(p.find((s) => s.trigger === 'weekly')).toBeTruthy();
    // Day 3 and Day 7 nudges exist.
    expect(p.map((s) => s.id)).toEqual(expect.arrayContaining(['day3-new-clutter', 'day7-weekly-health']));
    // Nothing else is scheduled beyond day 7: the repeaters carry on.
    const dates = p.filter((s) => s.trigger === 'date').map((s) => (s as { at: number }).at);
    expect(Math.max(...dates)).toBeLessThanOrEqual(now.getTime() + 8 * 86400000);
  });
  it('adds Day 1 Recently Deleted only with pending bytes, and >80% storage alert only above 80%', () => {
    expect(planReminders({ now, fmtBytes: fmt }).some((s) => s.kind === 'recently_deleted')).toBe(false);
    expect(planReminders({ now, fmtBytes: fmt, pendingBytes: 5000 }).some((s) => s.kind === 'recently_deleted')).toBe(true);
    expect(planReminders({ now, fmtBytes: fmt, usedRatio: STORAGE_ALERT_RATIO }).some((s) => s.kind === 'storage_alert')).toBe(false);
    expect(planReminders({ now, fmtBytes: fmt, usedRatio: 0.91 }).find((s) => s.kind === 'storage_alert')?.title).toContain('91%');
  });
  it('builds PII-free OneSignal tags', () => {
    const t = retentionTags({ streak: 4, usedRatio: 0.86, pendingBytes: 10, isPro: false, daysSinceInstall: 3.7 });
    expect(t).toEqual({ klenzer_streak: '4', klenzer_storage_pct: '86', klenzer_storage_over_80: '1', klenzer_pending_recently_deleted: '1', klenzer_is_pro: '0', klenzer_journey_day: '3' });
  });
});

describe('win-back offers (Remote Config)', () => {
  it('falls back to safe defaults', () => {
    expect(parseWinback(() => undefined)).toEqual(WINBACK_DEFAULTS);
    expect(WINBACK_DEFAULTS.enabled).toBe(false);
  });
  it('parses config and gates on inactivity and Pro', () => {
    const cfg: Record<string, string> = { winback_enabled: 'true', winback_after_inactive_days: '10', winback_badge: '50% off', winback_headline: 'Hi again' };
    const o = parseWinback((k) => cfg[k]);
    expect(o).toMatchObject({ enabled: true, afterInactiveDays: 10, badge: '50% off', headline: 'Hi again' });
    expect(winbackEligible(o, 12, false)).toBe(true);
    expect(winbackEligible(o, 3, false)).toBe(false);
    expect(winbackEligible(o, 30, true)).toBe(false);
  });
});

describe('contextual paywall trigger', () => {
  it('Pro never sees the paywall; free users hit it only when the quota is spent', () => {
    expect(paywallTrigger({ isPro: true, planItems: 50, remaining: 0 }).action).toBe('run');
    expect(paywallTrigger({ isPro: false, planItems: 50, remaining: 0 })).toEqual({ action: 'paywall', placement: 'daily-limit', blocked: 50 });
    expect(paywallTrigger({ isPro: false, planItems: 5, remaining: 10 }).action).toBe('run');
  });
});
