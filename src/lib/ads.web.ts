export function markPaywallOrPurchasePrompt(): void {}

export async function initAds(): Promise<void> {}

export async function preloadInterstitial(): Promise<void> {}

export async function tryShowInterstitial(): Promise<'shown' | 'skipped'> {
  return 'skipped';
}

export async function showRewardedForConvert(): Promise<'granted' | 'unavailable' | 'dismissed'> {
  return 'unavailable';
}