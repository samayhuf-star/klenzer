import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AdCaps } from './adRemoteConfig';

const KEYS = {
  lastFullscreen: 'klenzer.ads.lastFullscreen.v1',
  sessionCount: 'klenzer.ads.sessionFullscreen.v1',
  paywallUntil: 'klenzer.ads.paywallCooldown.v1',
  firstLaunchDone: 'klenzer.ads.firstLaunch.v1',
};

let sessionFullscreen = 0;
let lastFullscreenAt = 0;
let paywallCooldownUntil = 0;

export async function loadAdSessionState(): Promise<void> {
  try {
    const [last, count, paywall, first] = await Promise.all([
      AsyncStorage.getItem(KEYS.lastFullscreen),
      AsyncStorage.getItem(KEYS.sessionCount),
      AsyncStorage.getItem(KEYS.paywallUntil),
      AsyncStorage.getItem(KEYS.firstLaunchDone),
    ]);
    lastFullscreenAt = Number(last) || 0;
    sessionFullscreen = Number(count) || 0;
    paywallCooldownUntil = Number(paywall) || 0;
    if (!first) {
      await AsyncStorage.setItem(KEYS.firstLaunchDone, '1');
    }
  } catch {}
}

export async function hasCompletedFirstLaunch(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEYS.firstLaunchDone)) === '1';
  } catch {
    return true;
  }
}

export function markPaywallOrPurchasePrompt(): void {
  paywallCooldownUntil = Date.now() + 2 * 60 * 1000;
  AsyncStorage.setItem(KEYS.paywallUntil, String(paywallCooldownUntil)).catch(() => {});
}

export function canShowFullscreenAd(caps: AdCaps, opts: { onboarding?: boolean } = {}): boolean {
  if (opts.onboarding) return false;
  const now = Date.now();
  if (now < paywallCooldownUntil) return false;
  if (sessionFullscreen >= caps.fullscreenSessionCap) return false;
  if (lastFullscreenAt && now - lastFullscreenAt < caps.fullscreenIntervalMs) return false;
  return true;
}

export function recordFullscreenShown(): void {
  const now = Date.now();
  lastFullscreenAt = now;
  sessionFullscreen += 1;
  AsyncStorage.multiSet([
    [KEYS.lastFullscreen, String(now)],
    [KEYS.sessionCount, String(sessionFullscreen)],
  ]).catch(() => {});
}

export async function resetSessionFullscreenCount(): Promise<void> {
  sessionFullscreen = 0;
  await AsyncStorage.setItem(KEYS.sessionCount, '0').catch(() => {});
}
/** When the last interstitial / app-open ad was shown (ms epoch, 0 if never). Used to keep review prompts away from ads. */
export function lastFullscreenAdAt(): number {
  return lastFullscreenAt;
}
