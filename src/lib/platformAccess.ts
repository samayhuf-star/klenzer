/**
 * Platform access model.
 *
 * iOS: unchanged. Pro features follow the store entitlement (`isPro`), and ads are hidden for Pro.
 * Android: free with ads, with an optional Pro upgrade. Every feature is unlocked for everyone, so
 * nothing is blocked by a paywall. Ads show for free users; buying Pro (any plan) stops all ads.
 * The optional paywall after onboarding, the Settings upgrade card and Restore Purchases stay.
 *
 * `hasProFeatures` drives feature gates and free-limit UI.
 * `adsSuppressed` is what the ad components receive as their "subscriber" flag.
 */
export type OS = string;

/** Platforms where Pro features follow the store entitlement. */
const PAYWALLED: readonly OS[] = ['ios', 'web'];

/** True when this platform unlocks every feature for free (Android). */
export function isFreeWithAdsPlatform(os: OS): boolean {
  return !PAYWALLED.includes(os);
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

/** Whether purchase UI (optional paywall, upgrade card, restore purchases) may be shown. */
export function purchaseUiEnabled(_os: OS): boolean {
  return true;
}
