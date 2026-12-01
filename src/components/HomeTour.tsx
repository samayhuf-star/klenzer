import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tourSteps } from '../lib/help';
import { fonts, makeStyles, radius, useColors } from '../theme';
import { Button } from './Button';

/**
 * Four-card walkthrough shown on Home the first time it opens after setup (and again from
 * Settings or Help). It sits over Home, so the paywall or any other screen pushed on top
 * still covers it.
 */
export function HomeTour({ onDone, reduceMotion }: { onDone: () => void; reduceMotion: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const steps = tourSteps(Platform.OS === 'ios' ? 'ios' : 'android');
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;
  const next = () => {
    Haptics.selectionAsync().catch(() => {});
    if (last) onDone();
    else setI(i + 1);
  };
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(220)}
      exiting={reduceMotion ? undefined : FadeOut.duration(180)}
      style={[StyleSheet.absoluteFill, styles.scrim, { paddingBottom: insets.bottom + 24 }]}
      accessibilityViewIsModal
      testID="home-tour">
      <Animated.View key={i} entering={reduceMotion ? undefined : FadeInDown.duration(260)} style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name={step.icon as keyof typeof Ionicons.glyphMap} size={30} color={colors.blue} />
        </View>
        <Text style={styles.count}>
          {i + 1} of {steps.length}
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {step.title}
        </Text>
        <Text style={styles.body}>{step.body}</Text>
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {steps.map((s, n) => (
            <View key={s.title} style={[styles.dot, n === i && styles.dotOn]} />
          ))}
        </View>
        <Button label={last ? 'Got it' : 'Next'} onPress={next} testID="tour-next" />
        {last ? (
          <Text
            style={styles.link}
            accessibilityRole="button"
            onPress={() => {
              onDone();
              router.push('/help');
            }}
            testID="tour-help">
            Read Help & FAQ
          </Text>
        ) : (
          <Text style={styles.link} accessibilityRole="button" onPress={onDone} testID="tour-skip">
            Skip tour
          </Text>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    scrim: { backgroundColor: colors.scrim, justifyContent: 'flex-end', paddingHorizontal: 16, zIndex: 50 },
    card: { backgroundColor: colors.card, borderRadius: radius.xl, padding: 22, paddingBottom: 14, borderWidth: 1, borderColor: colors.line },
    iconWrap: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' },
    count: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2, color: colors.ink3, marginTop: 16, textTransform: 'uppercase' },
    title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, letterSpacing: -0.5, marginTop: 4 },
    body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22, color: colors.ink2, marginTop: 8 },
    dots: { flexDirection: 'row', gap: 6, marginTop: 18, marginBottom: 16 },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.track },
    dotOn: { width: 22, backgroundColor: colors.blue },
    link: { fontFamily: fonts.semi, fontSize: 15, color: colors.blue, textAlign: 'center', paddingVertical: 12 },
  }),
);
