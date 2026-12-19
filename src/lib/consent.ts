import { Platform } from 'react-native';
import { ADMOB_APP_IDS } from '../../admob.config';

let consentReady = false;
let consentPromise: Promise<boolean> | null = null;

/**
 * ATT (iOS) and Google UMP consent, then Mobile Ads SDK initialization.
 * Must run before any ad request.
 */
export async function prepareAdsConsent(): Promise<boolean> {
  if (consentPromise) return consentPromise;
  consentPromise = (async () => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
    try {
      if (Platform.OS === 'ios') {
        // ATT can be unavailable (iPad / Apple Silicon Mac windows, simulators). Never let that block consent or ads init.
        try {
          const { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } = await import('expo-tracking-transparency');
          const cur = await getTrackingPermissionsAsync();
          if (cur.status === 'undetermined') await requestTrackingPermissionsAsync();
        } catch (e) {
          console.log('[klenzer-consent] ATT unavailable', e);
        }
      }

      const mobileAdsMod = await import('react-native-google-mobile-ads');
      const { AdsConsent, AdsConsentStatus } = mobileAdsMod;
      const mobileAds = mobileAdsMod.default;
      let info = await AdsConsent.requestInfoUpdate();
      if (info.status === AdsConsentStatus.REQUIRED && info.isConsentFormAvailable) {
        await AdsConsent.showForm();
        info = await AdsConsent.requestInfoUpdate();
      }
      consentReady = info.canRequestAds === true
        || info.status === AdsConsentStatus.OBTAINED
        || info.status === AdsConsentStatus.NOT_REQUIRED;

      await mobileAds().setRequestConfiguration({
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
      });
      await mobileAds().initialize();
      void ADMOB_APP_IDS;
      return consentReady;
    } catch (e) {
      console.log('[klenzer-consent] ads consent failed', e);
      consentReady = false;
      return false;
    }
  })();
  return consentPromise;
}

export function adsConsentReady(): boolean {
  return consentReady;
}