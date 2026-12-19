import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { OnDevicePill } from '../components/Pill';
import { PressableScale } from '../components/PressableScale';
import { Screen } from '../components/Screen';
import { ThemeToggle } from '../components/ThemeToggle';
import { logAnalyticsEvent, onboardingStepEvent } from '../lib/analytics';
import { ONBOARDING_SLIDES } from '../lib/onboarding-copy';
import { useStore } from '../lib/store';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, radius, useElevation, useTheme } from '../theme';

export default function Onboarding() {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { finishOnboarding, requestAccess } = useStore();
  const x = useSharedValue(0);
  const [i, setI] = useState(0);
  const list = useRef<FlatList<(typeof ONBOARDING_SLIDES)[number]>>(null);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });
  const slide = ONBOARDING_SLIDES[i];
  const last = i === ONBOARDING_SLIDES.length - 1;
  const compact = height < 700 || fontScale > 1.25;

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
    // Ask for Photos in context: only after the slide has explained why.
    if (slide.action === 'photos') await requestAccess();
    advance();
  }, [advance, requestAccess, slide.action]);

  return (
    <Screen>
      <View style={{ flex: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 10 }}>
        <View style={styles.top}>
          <ThemeToggle />
          <Text style={[styles.step, { color: colors.text2 }]} accessibilityLabel={`Step ${i + 1} of ${ONBOARDING_SLIDES.length}`}>
            {i + 1} of {ONBOARDING_SLIDES.length}
          </Text>
          <View style={{ minWidth: MIN_TARGET }}>
            {!last && (
              <PressableScale onPress={finishOnboarding} accessibilityLabel="Skip" accessibilityHint="Skips the introduction" style={styles.skip}>
                <Text style={[styles.skipText, { color: colors.accent }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>Skip</Text>
              </PressableScale>
            )}
          </View>
        </View>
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
              <Hero icon={item.icon as keyof typeof Ionicons.glyphMap} compact={compact} first={index === 0} />
              {index === 1 && <View style={{ marginTop: 14 }}><OnDevicePill /></View>}
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>
                {item.title}
              </Text>
              <Text style={[styles.body, { color: colors.text2 }]}>{item.body}</Text>
            </View>
          )}
        />
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {ONBOARDING_SLIDES.map((s, k) => (
            <Dot key={s.title} k={k} x={x} width={width} />
          ))}
        </View>
        <View style={styles.cta}>
          <Button testID={i === 0 ? 'onboarding-start' : 'onboarding-continue'} label={slide.cta} onPress={() => void onPrimary()} />
          {slide.action === 'photos' && <Button variant="ghost" label="Not now" onPress={advance} />}
        </View>
      </View>
    </Screen>
  );
}

/** Glow orb with a fan of glass cards behind it (decorative; hidden from VoiceOver). */
function Hero({ icon, compact, first }: { icon: keyof typeof Ionicons.glyphMap; compact: boolean; first: boolean }) {
  const { colors } = useTheme();
  const elevation = useElevation('raised');
  const size = compact ? 110 : 150;
  return (
    <View style={{ height: size + 70, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {first && (
        <>
          <View style={[styles.glass, elevation, { backgroundColor: colors.card, borderColor: colors.cardBorder, transform: [{ rotate: '-12deg' }, { translateX: -size * 0.62 }] }]}>
            <Ionicons name="image" size={30} color={colors.info} />
          </View>
          <View style={[styles.glass, elevation, { backgroundColor: colors.card, borderColor: colors.cardBorder, transform: [{ rotate: '12deg' }, { translateX: size * 0.62 }] }]}>
            <Ionicons name="videocam" size={30} color={colors.warning} />
          </View>
        </>
      )}
      <LinearGradient colors={colors.ring} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={[styles.orb, { width: size, height: size, borderRadius: size / 2, shadowColor: colors.glow }]}>
        <View style={[styles.orbCore, { width: size - 18, height: size - 18, borderRadius: (size - 18) / 2, backgroundColor: colors.hero }]}>
          <Ionicons name={icon} size={size * 0.38} color={colors.accent} />
        </View>
      </LinearGradient>
    </View>
  );
}

function Dot({ k, x, width }: { k: number; x: SharedValue<number>; width: number }) {
  const { colors } = useTheme();
  const s = useAnimatedStyle(() => ({
    width: interpolate(x.value, [(k - 1) * width, k * width, (k + 1) * width], [8, 26, 8], Extrapolation.CLAMP),
    opacity: interpolate(x.value, [(k - 1) * width, k * width, (k + 1) * width], [0.35, 1, 0.35], Extrapolation.CLAMP),
  }));
  return <Animated.View style={[styles.dot, { backgroundColor: colors.accent }, s]} />;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  step: { fontFamily: fonts.semi, fontSize: 13 },
  skip: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontFamily: fonts.bold, fontSize: 15 },
  glass: { position: 'absolute', width: 76, height: 96, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  orb: { alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.55, shadowRadius: 28, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  orbCore: { alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 31, lineHeight: 36, letterSpacing: -0.7, textAlign: 'center', marginTop: 14 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25, textAlign: 'center', marginTop: 12, maxWidth: 340 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginBottom: 14 },
  dot: { height: 8, borderRadius: radius.pill },
  cta: { paddingHorizontal: 24, gap: 6 },
});
