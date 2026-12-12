import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PastelScreen } from '../components/PastelScreen';
import { Sheep } from '../components/Sheep';
import { logAnalyticsEvent, onboardingStepEvent } from '../lib/analytics';
import { ONBOARDING_SLIDES } from '../lib/onboarding-copy';
import { useStore } from '../lib/store';
import { colors, fonts, radius, shadow } from '../theme';

const STEP_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  'sparkles-outline',
  'copy-outline',
  'videocam-outline',
  'cloud-offline-outline',
  'flag-outline',
  'lock-closed-outline',
  'shield-checkmark-outline',
  'images-outline',
  'notifications-outline',
];

export default function Onboarding() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { finishOnboarding, requestAccess, setReminders } = useStore();
  const x = useSharedValue(0);
  const [i, setI] = useState(0);
  const list = useRef<FlatList<(typeof ONBOARDING_SLIDES)[number]>>(null);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });
  const slide = ONBOARDING_SLIDES[i];
  const last = i === ONBOARDING_SLIDES.length - 1;
  const sheep = Math.min(190, Math.max(130, width * 0.46), height < 700 ? 140 : 190);

  useEffect(() => {
    void logAnalyticsEvent(onboardingStepEvent(i + 1));
  }, [i]);

  const advance = useCallback(() => {
    if (last) {
      finishOnboarding();
      return;
    }
    list.current?.scrollToIndex({ index: i + 1, animated: true });
  }, [finishOnboarding, i, last]);

  const onPrimary = useCallback(async () => {
    if (slide.action === 'photos') {
      await requestAccess();
      advance();
      return;
    }
    if (slide.action === 'notifications') {
      const r = await setReminders(true);
      if (r === 'blocked') advance();
      else advance();
      return;
    }
    advance();
  }, [advance, requestAccess, setReminders, slide.action]);

  return (
    <PastelScreen>
      <LinearGradient colors={['#F7F2FF', '#E8FFF8', '#F7F2FF']} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 10 }}>
        <Text style={styles.step}>
          {i + 1} of {ONBOARDING_SLIDES.length}
        </Text>
        <Animated.FlatList
          ref={list as never}
          data={ONBOARDING_SLIDES}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(s) => s.title}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index }) => (
            <View style={{ width, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center' }}>
              <View style={styles.iconRing}>
                <Ionicons name={STEP_ICONS[index] ?? 'ellipse-outline'} size={28} color={colors.blue} />
              </View>
              <Sheep mood={item.mood} size={sheep} />
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
          )}
        />
        <View style={styles.dots}>
          {ONBOARDING_SLIDES.map((s, k) => (
            <Dot key={s.title} k={k} x={x} width={width} />
          ))}
        </View>
        <View style={styles.cta}>
          <Button
            testID={i === 0 ? 'onboarding-start' : 'onboarding-continue'}
            label={last ? 'See plans' : slide.cta}
            onPress={() => void onPrimary()}
          />
          {slide.action === 'notifications' && (
            <Button variant="ghost" label="Not now" onPress={advance} />
          )}
          {slide.action === 'photos' && (
            <Button variant="ghost" label="Not now" onPress={advance} />
          )}
        </View>
      </View>
    </PastelScreen>
  );
}

function Dot({ k, x, width }: { k: number; x: SharedValue<number>; width: number }) {
  const s = useAnimatedStyle(() => ({
    width: interpolate(x.value, [(k - 1) * width, k * width, (k + 1) * width], [8, 26, 8], Extrapolation.CLAMP),
    opacity: interpolate(x.value, [(k - 1) * width, k * width, (k + 1) * width], [0.35, 1, 0.35], Extrapolation.CLAMP),
  }));
  return <Animated.View style={[styles.dot, s]} />;
}

const styles = StyleSheet.create({
  step: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink3, textAlign: 'center', marginBottom: 4 },
  iconRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    ...shadow,
  },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, color: colors.ink, letterSpacing: -0.7, textAlign: 'center', marginTop: 8 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.ink2, textAlign: 'center', marginTop: 12, maxWidth: 340 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginBottom: 14 },
  dot: { height: 8, borderRadius: radius.pill, backgroundColor: colors.blue },
  cta: { paddingHorizontal: 24, gap: 4 },
});