import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PastelScreen } from '../components/PastelScreen';
import { Sheep } from '../components/Sheep';
import { ONBOARDING_SLIDES } from '../lib/onboarding-copy';
import { useStore } from '../lib/store';
import { colors, fonts } from '../theme';

export default function Onboarding() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { isPro, finishOnboarding } = useStore();
  const { slide: slideRaw } = useLocalSearchParams<{ slide?: string }>();
  const x = useSharedValue(0);
  const [i, setI] = useState(0);
  const list = useRef<FlatList<(typeof ONBOARDING_SLIDES)[number]>>(null);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });
  const sheep = Math.min(210, Math.max(140, width * 0.52), height < 700 ? 150 : 210);
  const last = i === ONBOARDING_SLIDES.length - 1;

  const resumeIndex = useMemo(() => {
    const idx = Number(slideRaw);
    if (Number.isFinite(idx) && idx >= 0 && idx < ONBOARDING_SLIDES.length) return idx;
    return null;
  }, [slideRaw]);

  useFocusEffect(
    useCallback(() => {
      if (resumeIndex == null) return;
      setI(resumeIndex);
      requestAnimationFrame(() => {
        list.current?.scrollToIndex({ index: resumeIndex, animated: false });
      });
    }, [resumeIndex]),
  );

  const openPaywall = (screenIndex: number) => {
    const onLast = screenIndex === ONBOARDING_SLIDES.length - 1;
    if (isPro) {
      if (onLast) {
        finishOnboarding();
        router.replace('/');
        return;
      }
      list.current?.scrollToIndex({ index: screenIndex + 1, animated: true });
      setI(screenIndex + 1);
      return;
    }
    const placement = onLast ? 'onboarding_final' : 'onboarding_step';
    router.push({
      pathname: '/paywall',
      params: {
        placement,
        screen_index: String(screenIndex),
        return_slide: onLast ? '' : String(screenIndex + 1),
      },
    });
  };

  return (
    <PastelScreen>
      <View style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
        <Animated.FlatList
          ref={list as never}
          data={ONBOARDING_SLIDES}
          horizontal
          pagingEnabled
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(s) => s.title}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <View style={{ width, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' }}>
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
          <Button label={last ? 'Get started' : 'Continue'} onPress={() => openPaywall(i)} />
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
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.ink, letterSpacing: -0.7, textAlign: 'center', marginTop: 12 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, color: colors.ink2, textAlign: 'center', marginTop: 12, maxWidth: 340 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginBottom: 18 },
  dot: { height: 8, borderRadius: 4, backgroundColor: colors.blue },
  cta: { paddingHorizontal: 24 },
});