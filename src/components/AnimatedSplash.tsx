import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { colors, fonts } from '../theme';
import { PastelScreen } from './PastelScreen';
import { Sheep } from './Sheep';

/** Continues from the native splash into the living sheep. */
export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const word = useSharedValue(0);
  const out = useSharedValue(1);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    word.value = withDelay(280, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
  }, [word]);

  useEffect(() => {
    if (!ready) return;
    out.value = withDelay(1200, withTiming(0, { duration: 420 }, (done) => done && runOnJS(onDone)()));
  }, [ready, onDone, out]);

  const wordStyle = useAnimatedStyle(() => ({ opacity: word.value, transform: [{ translateY: (1 - word.value) * 12 }] }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: out.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, rootStyle]} pointerEvents="auto">
      <PastelScreen>
        <Animated.View style={styles.center}>
          <Sheep mood="light" size={210} />
          <Animated.View style={[styles.wordWrap, wordStyle]}>
            <Text style={styles.word}>Klenzer</Text>
            <Text style={styles.tag}>A lighter phone, with a friend</Text>
          </Animated.View>
        </Animated.View>
      </PastelScreen>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  wordWrap: { alignItems: 'center', gap: 6, marginTop: 8 },
  word: { color: colors.ink, fontSize: 40, letterSpacing: -1, fontFamily: fonts.display },
  tag: { color: colors.ink2, fontSize: 15, fontFamily: fonts.medium },
});
