import { formatBytes } from './format';
import { consumeAllowance, dailyLimitReached, decideGate, FREE_DAILY_ACTIONS, freshAllowance, remainingFree } from './gating';
import { mascotHook, mascotMood, STORAGE_HEAVY_MIN, STORAGE_LIGHT_MAX } from './mascot';
import { DAILY_LIMIT_TITLE, GO_UNLIMITED, HOME_BANNER_TITLE, MAYBE_LATER, PAYWALL_PLACEMENTS, paywallCanDismiss, paywallCopy, plansForPaywall, postScanHeadline, PRESERVED_PRODUCT_IDS, purchaseCta, showStorageBanner, speechLine, TRIAL_CTA } from './paywall';
import { PRO_ENTITLEMENT_ID } from './config';
import { CARE_BODY, CARE_TITLE } from './home-dashboard';
import { ONBOARDING_SLIDES } from './onboarding-copy';
import { PRIVACY_SECTIONS } from './privacy';
import fs from 'fs';
import path from 'path';

const BANNED = /\b(artificial intelligence|\bAI\b|diagnos(?:is|e|tic)|medical|therapy|clinical|physician|doctor|symptom|health\s*score|treatment)\b/i;

describe('mascot storage states', () => {
  it('uses the light, calm and heavy bands', () => {
    expect(STORAGE_LIGHT_MAX).toBe(0.4);
    expect(STORAGE_HEAVY_MIN).toBe(0.8);
    expect(mascotMood(0, false)).toBe('light');
    expect(mascotMood(0.4, false)).toBe('light');
    expect(mascotMood(0.41, false)).toBe('calm');
    expect(mascotMood(0.79, false)).toBe('calm');
    expect(mascotMood(0.8, false)).toBe('heavy');
    expect(mascotMood(0.93, false)).toBe('heavy');
    expect(mascotMood(Number.NaN, false)).toBe('calm');
  });

  it('feels heavy when the daily limit is reached, even with free space', () => {
    expect(mascotMood(0.1, true)).toBe('heavy');
    expect(mascotHook('light')).toBe('Feeling light & cozy!');
    expect(mascotHook('heavy')).toBe('Your buddy is feeling heavy');
    expect(mascotHook('calm')).toBe('Cozy and calm');
  });
});

describe('daily 10-action limit', () => {
  const now = new Date(2026, 11, 1, 15, 0, 0);

  it('allows 10 free deletes and then needs the paywall', () => {
    expect(FREE_DAILY_ACTIONS).toBe(10);
    let allowance = freshAllowance(now);
    expect(remainingFree(allowance, now)).toBe(10);
    expect(decideGate({ isPro: false, feature: 'delete', count: 1, remaining: 10 }).needsPaywall).toBe(false);
    allowance = consumeAllowance(allowance, 10, now);
    expect(dailyLimitReached(false, allowance, now)).toBe(true);
    expect(remainingFree(allowance, now)).toBe(0);
    expect(decideGate({ isPro: false, feature: 'delete', count: 1, remaining: 0 })).toMatchObject({
      needsPaywall: true,
      freeNow: 0,
      blocked: 1,
    });
  });

  it('lets a batch use the free remainder and sends the rest to Pro', () => {
    const gate = decideGate({ isPro: false, feature: 'delete', count: 12, remaining: 10 });
    expect(gate).toMatchObject({ freeNow: 10, blocked: 2, needsPaywall: true, countsAgainstAllowance: true });
  });

  it('keeps convert on Pro and gives Pro unlimited deletes', () => {
    expect(decideGate({ isPro: false, feature: 'convert', count: 2, remaining: 10 })).toMatchObject({
      needsPaywall: true,
      freeNow: 0,
      countsAgainstAllowance: false,
    });
    expect(decideGate({ isPro: true, feature: 'delete', count: 40, remaining: 0 }).needsPaywall).toBe(false);
    expect(decideGate({ isPro: true, feature: 'convert', count: 4, remaining: 0 }).needsPaywall).toBe(false);
    expect(dailyLimitReached(true, consumeAllowance(freshAllowance(now), 10, now), now)).toBe(false);
  });

  it('resets the count on the next local day and never counts past 10', () => {
    const used = consumeAllowance(freshAllowance(now), 99, now);
    expect(used.used).toBe(10);
    const tomorrow = new Date(2026, 11, 2, 0, 5, 0);
    expect(remainingFree(used, tomorrow)).toBe(10);
    expect(dailyLimitReached(false, used, tomorrow)).toBe(false);
  });
});

describe('paywall placements and product ids', () => {
  it('keeps the store product ids and the Pro entitlement', () => {
    expect(PRESERVED_PRODUCT_IDS).toEqual([
      'com.krosz.klenzer.yearly',
      'com.krosz.klenzer.monthly',
      'com.krosz.klenzer.weekly',
      'com.krosz.klenzer.lifetime',
    ]);
    expect(PRO_ENTITLEMENT_ID).toBe('klenzer_pro');
  });

  it('defines all 6 placements', () => {
    expect(PAYWALL_PLACEMENTS.map((p) => p.id)).toEqual([
      'onboarding',
      'daily-limit',
      'post-scan',
      'home-banner',
      'speech-bubble',
      'settings',
    ]);
    expect(PAYWALL_PLACEMENTS.find((p) => p.id === 'onboarding')).toMatchObject({ cta: TRIAL_CTA, secondary: MAYBE_LATER });
    expect(paywallCanDismiss('onboarding')).toBe(true);
    expect(paywallCanDismiss('daily-limit')).toBe(true);
    expect(paywallCanDismiss('settings')).toBe(true);
    expect(DAILY_LIMIT_TITLE).toBe('Your storage buddy needs a break');
    expect(HOME_BANNER_TITLE).toBe('Unlock Pro to lighten the load');
    expect(GO_UNLIMITED).toBe('Go Unlimited');
    expect(PAYWALL_PLACEMENTS.find((p) => p.id === 'speech-bubble')).toMatchObject({ dismissible: true });
  });

  it('highlights a yearly trial and keeps lifetime plus any extra package', () => {
    expect(purchaseCta({ kind: 'yearly', trialDays: 7, title: 'Annual' })).toBe('Start 7-day free trial');
    expect(purchaseCta({ kind: 'lifetime', trialDays: null, title: 'Lifetime' })).toBe('Get Lifetime');
    const ordered = plansForPaywall([
      { kind: 'lifetime', id: 'com.krosz.klenzer.lifetime' },
      { kind: 'extra', id: 'com.krosz.klenzer.extra' },
      { kind: 'monthly', id: 'com.krosz.klenzer.monthly' },
      { kind: 'yearly', id: 'com.krosz.klenzer.yearly' },
    ]);
    expect(ordered.map((p) => p.kind)).toEqual(['yearly', 'monthly', 'lifetime', 'extra']);
    expect(postScanHeadline(formatBytes(2.4e9))).toBe('2.4 GB ready to free');
    expect(paywallCopy('post-scan', '2.4 GB').title).toBe('2.4 GB ready to free');
    expect(paywallCopy('daily-limit', null).title).toBe(DAILY_LIMIT_TITLE);
    expect(paywallCopy('daily-limit', null).mood).toBe('heavy');
  });

  it('shows the home banner only when storage is high and the person is not Pro', () => {
    expect(showStorageBanner(0.8, false)).toBe(true);
    expect(showStorageBanner(0.79, false)).toBe(false);
    expect(showStorageBanner(0.95, true)).toBe(false);
  });

  it('offers one dismissible speech line and hides it for Pro', () => {
    const line = speechLine({ isPro: false, mood: 'heavy', limitReached: false, hasScan: false, showingPostScan: false, dismissed: [] });
    expect(line?.id).toBe('heavy');
    const gone = speechLine({ isPro: false, mood: 'heavy', limitReached: false, hasScan: false, showingPostScan: false, dismissed: ['heavy'] });
    expect(gone?.id).not.toBe('heavy');
    expect(speechLine({ isPro: true, mood: 'heavy', limitReached: true, hasScan: true, showingPostScan: false, dismissed: [] })).toBeNull();
  });

  it('gates web screenshot demo behind dev and web only', () => {
    const src = fs.readFileSync(path.join(__dirname, 'screenshot-demo.ts'), 'utf8');
    expect(src).toContain('__DEV__');
    expect(src).toContain("Platform.OS !== 'web'");
    expect(src).toMatch(/EXPO_PUBLIC_SCREENSHOT_DEMO/);
  });

  it('logs Firebase onboarding and purchase funnel events', () => {
    const analyticsSrc = fs.readFileSync(path.join(__dirname, 'analytics.ts'), 'utf8');
    expect(analyticsSrc).toContain('onboarding_complete');
    expect(analyticsSrc).toContain('onboarding_step_');
    expect(analyticsSrc).toContain('paywall_shown');
    expect(analyticsSrc).toContain('purchase_started');
    expect(analyticsSrc).toContain('purchase_completed');
    const paywallSrc = fs.readFileSync(path.join(__dirname, '../app/paywall.tsx'), 'utf8');
    expect(paywallSrc).toContain('load_ms');
    expect(paywallSrc).not.toContain('Loading prices from');
    expect(paywallSrc).toContain('getPlansSnapshotSync');
  });

  it('keeps purchase and restore on the native store path', () => {
    const src = fs.readFileSync(path.join(__dirname, 'purchases.ts'), 'utf8');
    expect(src).toContain('export async function buy');
    expect(src).toContain('export async function restore');
    expect(src).toContain('requestPurchase');
    expect(src).toContain('restorePurchases');
    expect(src).toContain('expo-iap');
    expect(src).toContain('PRO_ENTITLEMENT_ID');
    expect(src).not.toContain('react-native-purchases');
    expect(src).not.toContain('com.krosz.klenzer.yearly.v2');
  });
});

describe('onboarding', () => {
  it('has 8–10 polished slides with permission priming', () => {
    expect(ONBOARDING_SLIDES.length).toBeGreaterThanOrEqual(8);
    expect(ONBOARDING_SLIDES.length).toBeLessThanOrEqual(10);
    const actions = ONBOARDING_SLIDES.map((s) => s.action);
    expect(actions).toContain('photos');
    expect(actions).toContain('notifications');
  });
});

describe('copy audit', () => {
  const blobs = [
    ...ONBOARDING_SLIDES.flatMap((s) => [s.title, s.body]),
    ...PRIVACY_SECTIONS.flatMap((s) => [s.h, s.p]),
    ...PAYWALL_PLACEMENTS.map((p) => JSON.stringify(p)),
    paywallCopy('onboarding', null).title,
    paywallCopy('onboarding', null).body,
    paywallCopy('daily-limit', null).body,
    paywallCopy('settings', null).body,
    mascotHook('light'),
    mascotHook('heavy'),
    mascotHook('calm'),
    HOME_BANNER_TITLE,
    CARE_TITLE,
    CARE_BODY,
    GO_UNLIMITED,
    TRIAL_CTA,
    MAYBE_LATER,
  ];

  it('makes no AI or medical claims', () => {
    for (const line of blobs) expect(line).not.toMatch(BANNED);
  });
});
