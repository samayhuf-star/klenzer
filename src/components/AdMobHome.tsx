import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { loadAdRemoteConfig } from '../lib/adRemoteConfig';
import { adsConsentReady, prepareAdsConsent } from '../lib/consent';
import { colors, fonts, radius, shadow } from '../theme';

type Props = {
  isSubscriber: boolean;
};

/** Bottom banner + optional native card in the tools list for free users. */
export function HomeBannerAd({ isSubscriber }: Props) {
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
      <Text style={styles.adLabel}>Sponsored</Text>
      <BannerAd unitId={unitId} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={{ requestNonPersonalizedAdsOnly: false }} />
    </View>
  );
}

export function ToolsNativeAd({ isSubscriber }: Props) {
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
        if (alive) setNativeAd(ad);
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
    <View style={styles.nativeCard} testID="home-native-ad">
      <Text style={styles.adLabel}>Sponsored</Text>
      <NativeAdView nativeAd={nativeAd}>
        <NativeAsset assetType={NativeAssetType.HEADLINE}>
          <Text style={styles.nativeHeadline}>{nativeAd.headline}</Text>
        </NativeAsset>
        <NativeAsset assetType={NativeAssetType.BODY}>
          <Text style={styles.nativeBody}>{nativeAd.body}</Text>
        </NativeAsset>
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text style={styles.nativeCta}>{nativeAd.callToAction}</Text>
        </NativeAsset>
      </NativeAdView>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerWrap: { marginTop: 16, alignItems: 'center', gap: 4 },
  adLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.ink3, textTransform: 'uppercase', letterSpacing: 0.6 },
  nativeCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 6, ...shadow },
  nativeHeadline: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  nativeBody: { fontFamily: fonts.body, fontSize: 13, color: colors.ink2, lineHeight: 18 },
  nativeCta: { fontFamily: fonts.semi, fontSize: 14, color: colors.blue, marginTop: 4 },
});