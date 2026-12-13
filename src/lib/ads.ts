import { Platform } from 'react-native';
import { loadAdRemoteConfig } from './adRemoteConfig';
import { canShowFullscreenAd, loadAdSessionState, markPaywallOrPurchasePrompt, recordFullscreenShown } from './adSession';
import { adsConsentReady, prepareAdsConsent } from './consent';
import { grantRewardedConvert } from './rewardedUnlock';

export { markPaywallOrPurchasePrompt };

let interstitial: import('react-native-google-mobile-ads').InterstitialAd | null = null;
let interstitialLoaded = false;

export async function initAds(isSubscriber: boolean): Promise<void> {
  if (isSubscriber || Platform.OS === 'web') return;
  await loadAdSessionState();
  await prepareAdsConsent();
  await loadAdRemoteConfig();
}

function subscriberBlocked(isSubscriber: boolean): boolean {
  return isSubscriber || !adsConsentReady();
}

export async function preloadInterstitial(isSubscriber: boolean): Promise<void> {
  if (subscriberBlocked(isSubscriber)) return;
  const { units, caps } = await loadAdRemoteConfig();
  if (!canShowFullscreenAd(caps)) return;
  try {
    const { InterstitialAd, AdEventType } = await import('react-native-google-mobile-ads');
    interstitial?.removeAllListeners();
    interstitial = InterstitialAd.createForAdRequest(units.interstitial);
    interstitialLoaded = false;
    interstitial.addAdEventListener(AdEventType.LOADED, () => {
      interstitialLoaded = true;
    });
    interstitial.addAdEventListener(AdEventType.CLOSED, () => {
      interstitialLoaded = false;
      void preloadInterstitial(isSubscriber);
    });
    interstitial.load();
  } catch (e) {
    console.log('[klenzer-ads] interstitial preload', e);
  }
}

export async function maybeShowInterstitial(isSubscriber: boolean, reason: 'done' | 'post_scan'): Promise<void> {
  if (subscriberBlocked(isSubscriber)) return;
  const { caps } = await loadAdRemoteConfig();
  if (!canShowFullscreenAd(caps)) return;
  if (!interstitial || !interstitialLoaded) {
    await preloadInterstitial(isSubscriber);
    return;
  }
  try {
    await interstitial.show();
    recordFullscreenShown();
    void reason;
  } catch (e) {
    console.log('[klenzer-ads] interstitial show', e);
  }
}

export async function showRewardedForConvert(isSubscriber: boolean): Promise<'granted' | 'skipped' | 'unavailable'> {
  if (isSubscriber) return 'skipped';
  if (subscriberBlocked(isSubscriber)) return 'unavailable';
  const { units } = await loadAdRemoteConfig();
  try {
    const { RewardedAd, RewardedAdEventType, AdEventType } = await import('react-native-google-mobile-ads');
    return await new Promise((resolve) => {
      const ad = RewardedAd.createForAdRequest(units.rewarded);
      let earned = false;
      const unsub = [
        ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          ad.show().catch(() => resolve('unavailable'));
        }),
        ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          earned = true;
        }),
        ad.addAdEventListener(AdEventType.CLOSED, async () => {
          unsub.forEach((u) => u());
          if (earned) {
            await grantRewardedConvert();
            resolve('granted');
          } else resolve('skipped');
        }),
      ];
      ad.load();
    });
  } catch {
    return 'unavailable';
  }
}
