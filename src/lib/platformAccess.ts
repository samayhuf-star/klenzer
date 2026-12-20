/**
 * Platform access model.
 *
 * iOS: unchanged. Pro features follow the store entitlement (`isPro`), and ads are hidden for Pro.
 * Android: AI Klenzer is free with ads. Every Pro feature is unlocked, ads always stay on, and the
 * paywall / upgrade / restore-purchases UI is not shown.
 *
 * `hasProFeatures` drives feature gates and free-limit UI.
 * `adsSuppressed` is what the ad components receive as their "subscriber" flag.
 */
export type OS = string;

/** True when this platform unlocks every Pro feature for free (Android). */
export function isFreeWithAdsPlatform(os: OS): boolean {
  return os === 'android';
}

/** Whether Pro features (unlimited cleanups, no daily limit) are available. */
export function hasProFeatures(isPro: boolean, os: OS): boolean {
  return isFreeWithAdsPlatform(os) ? true : isPro;
}

/** Whether ads must be suppressed (treated like a paying subscriber by the ad layer). */
export function adsSuppressed(isPro: boolean, os: OS): boolean {
  return isFreeWithAdsPlatform(os) ? false : isPro;
}

/** Whether purchase UI (paywall, upgrade card, restore purchases) may be shown. */
export function purchaseUiEnabled(os: OS): boolean {
  return !isFreeWithAdsPlatform(os);
}
