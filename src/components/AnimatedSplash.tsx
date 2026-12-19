import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { fonts, useReduceMotion, useTheme } from '../theme';
import { Text } from './AppText';
import { Screen } from './Screen';

/** Continues from the native splash into a calm wordmark. */
export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const word = useSharedValue(0);
  const out = useSharedValue(1);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    word.value = reduce ? 1 : withDelay(280, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
  }, [word, reduce]);

  useEffect(() => {
    if (!ready) return;
    out.value = withDelay(reduce ? 400 : 1000, withTiming(0, { duration: reduce ? 200 : 420 }, (done) => done && runOnJS(onDone)()));
  }, [ready, onDone, out, reduce]);

  const wordStyle = useAnimatedStyle(() => ({ opacity: word.value, transform: [{ translateY: (1 - word.value) * 12 }] }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: out.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, rootStyle]} pointerEvents="auto" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Screen>
        <View style={styles.center}>
          <View style={[styles.mark, { backgroundColor: colors.hero, borderColor: colors.heroBorder, shadowColor: colors.glow }]}>
            <Ionicons name="sparkles" size={44} color={colors.accent} />
          </View>
          <Animated.View style={[styles.wordWrap, wordStyle]}>
            <Text style={[styles.word, { color: colors.text }]}>AI Klenzer</Text>
            <Text style={[styles.tag, { color: colors.text2 }]}>Reclaim gigabytes. Privately.</Text>
          </Animated.View>
        </View>
      </Screen>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', zIndex: 100, gap: 18 },
  mark: { width: 96, height: 96, borderRadius: 32, borderWidth: 1, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } },
  wordWrap: { alignItems: 'center', gap: 6 },
  word: { fontSize: 38, letterSpacing: -1, fontFamily: fonts.display },
  tag: { fontSize: 15, fontFamily: fonts.medium },
});
