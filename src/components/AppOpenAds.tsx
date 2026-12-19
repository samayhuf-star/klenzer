import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { loadAdRemoteConfig } from '../lib/adRemoteConfig';
import { track } from '../lib/analytics';
import { canShowFullscreenAd, hasCompletedFirstLaunch, loadAdSessionState, recordFullscreenShown } from '../lib/adSession';
import { adsConsentReady, prepareAdsConsent } from '../lib/consent';

type Props = {
  isSubscriber: boolean;
  onboarded: boolean;
};

/** Warm-start app open ads. Skips first launch and onboarding. */
export function AppOpenAds({ isSubscriber, onboarded }: Props) {
  const adRef = useRef<import('react-native-google-mobile-ads').AppOpenAd | null>(null);

  useEffect(() => {
    if (isSubscriber || !onboarded || Platform.OS === 'web') return;
    let mounted = true;

    (async () => {
      if (!(await hasCompletedFirstLaunch())) return;
      await loadAdSessionState();
      await prepareAdsConsent();
      if (!adsConsentReady() || !mounted) return;
      const { units, caps } = await loadAdRemoteConfig();
      const { AppOpenAd } = await import('react-native-google-mobile-ads');
      const ad = AppOpenAd.createForAdRequest(units.appOpen);
      ad.load();
      adRef.current = ad;
      const sub = AppState.addEventListener('change', async (state) => {
        if (state !== 'active' || isSubscriber) return;
        if (!canShowFullscreenAd(caps, { onboarding: !onboarded })) return;
        const current = adRef.current;
        if (!current?.loaded) return;
        try {
          await current.show();
          recordFullscreenShown();
          void track.adImpression('app_open', 'warm_start');
          current.load();
        } catch {}
      });
      return () => sub.remove();
    })();

    return () => {
      mounted = false;
    };
  }, [isSubscriber, onboarded]);

  return null;
}