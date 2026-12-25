/**
 * Platform access model.
 *
 * iOS: unchanged. Pro features follow the store entitlement (`isPro`), and ads are hidden for Pro.
 * Android: 100% free with ads. Every feature is unlocked for everyone, ads always show, and there is
 * no paywall, upgrade card, "Go Pro" prompt or Restore Purchases anywhere (no purchase UI at all).
 *
 * `hasProFeatures` drives feature gates and free-limit UI.
 * `adsSuppressed` is what the ad components receive as their "subscriber" flag.
 */
export type OS = string;

/** True when this platform unlocks every feature for free (Android). */
export function isFreeWithAdsPlatform(os: OS): boolean {
  return os === 'android';
}

/** Whether Pro features (unlimited cleanups, no daily limit) are available. */
export function hasProFeatures(isPro: boolean, os: OS): boolean {
  return isFreeWithAdsPlatform(os) ? true : isPro;
}

/** Whether ads must be suppressed (treated like a paying subscriber by the ad layer). */
export function adsSuppressed(isPro: boolean, os: OS): boolean {
  // Android: ads show until the user buys Pro, then stop.
  return isPro;
}

/** Whether purchase UI (paywall, upgrade card, restore purchases) may be shown. Never on Android. */
export function purchaseUiEnabled(os: OS): boolean {
  return os !== 'android';
}
