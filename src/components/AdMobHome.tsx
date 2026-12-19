import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { loadAdRemoteConfig } from '../lib/adRemoteConfig';
import { track } from '../lib/analytics';
import { adsConsentReady, prepareAdsConsent } from '../lib/consent';
import { fonts, radius, useTheme } from '../theme';
import { Text } from './AppText';

type Props = {
  isSubscriber: boolean;
};

/** Bottom banner + optional native card in the tools list for free users. */
export function HomeBannerAd({ isSubscriber }: Props) {
  const { colors } = useTheme();
  const [unitId, setUnitId] = useState<string | null>(null);
  useEffect(() => {
    if (isSubscriber || Platform.OS === 'web') return;
    (async () => {
      await prepareAdsConsent();
      if (!adsConsentReady()) return;
      const { units } = await loadAdRemoteConfig();
      setUnitId(units.banner);
    })();
  }, [isSubscriber]);

  if (!unitId || isSubscriber) return null;

  const { BannerAd, BannerAdSize } = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
  return (
    <View style={styles.bannerWrap} testID="home-banner-ad">
      <Text style={[styles.adLabel, { color: colors.text3 }]}>Sponsored</Text>
      <BannerAd unitId={unitId} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={{ requestNonPersonalizedAdsOnly: false }} onAdLoaded={() => void track.adImpression('banner', 'home')} />
    </View>
  );
}

export function ToolsNativeAd({ isSubscriber }: Props) {
  const { colors } = useTheme();
  const [unitId, setUnitId] = useState<string | null>(null);
  const [nativeAd, setNativeAd] = useState<import('react-native-google-mobile-ads').NativeAd | null>(null);

  useEffect(() => {
    if (isSubscriber || Platform.OS === 'web') return;
    let alive = true;
    (async () => {
      await prepareAdsConsent();
      if (!adsConsentReady()) return;
      const { units } = await loadAdRemoteConfig();
      if (!alive) return;
      setUnitId(units.native);
      try {
        const { NativeAd } = await import('react-native-google-mobile-ads');
        const ad = await NativeAd.createForAdRequest(units.native);
        if (alive) {
          setNativeAd(ad);
          void track.adImpression('native', 'home_tools');
        }
      } catch {}
    })();
    return () => {
      alive = false;
      nativeAd?.destroy();
    };
  }, [isSubscriber]);

  if (!unitId || !nativeAd || isSubscriber) return null;

  const { NativeAdView, NativeAsset, NativeAssetType } = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
  return (
    <View style={[styles.nativeCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]} testID="home-native-ad">
      <Text style={[styles.adLabel, { color: colors.text3 }]}>Sponsored</Text>
      <NativeAdView nativeAd={nativeAd}>
        <NativeAsset assetType={NativeAssetType.HEADLINE}>
          <Text style={[styles.nativeHeadline, { color: colors.text }]}>{nativeAd.headline}</Text>
        </NativeAsset>
        <NativeAsset assetType={NativeAssetType.BODY}>
          <Text style={[styles.nativeBody, { color: colors.text2 }]}>{nativeAd.body}</Text>
        </NativeAsset>
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text style={[styles.nativeCta, { color: colors.accent }]}>{nativeAd.callToAction}</Text>
        </NativeAsset>
      </NativeAdView>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerWrap: { marginTop: 16, alignItems: 'center', gap: 4 },
  adLabel: { fontFamily: fonts.medium, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 },
  nativeCard: { borderRadius: radius.lg, borderWidth: 1, padding: 14, gap: 6 },
  nativeHeadline: { fontFamily: fonts.bold, fontSize: 16 },
  nativeBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  nativeCta: { fontFamily: fonts.semi, fontSize: 14, marginTop: 4 },
});
