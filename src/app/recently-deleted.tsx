import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { ContentContainer } from '../components/ContentContainer';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { formatBytes } from '../lib/format';
import { recentlyDeletedGuide } from '../lib/photosGuide';
import { useStore } from '../lib/store';
import { fonts, radius, useReduceMotion, useTheme } from '../theme';

const ROWS = [
  { icon: 'eye-off-outline', label: 'Hidden' },
  { icon: 'trash-outline', label: 'Recently Deleted' },
  { icon: 'copy-outline', label: 'Duplicates' },
] as const;

/** iOS lets no app draw on top of Photos, so the exact spot is shown here first, then Photos opens. */
export default function RecentlyDeleted() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const { pending, openPhotos, dismissPending } = useStore();
  const guide = recentlyDeletedGuide(Platform.OS === 'ios' ? Platform.Version : 26);

  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [reduce, pulse]);
  const glow = useAnimatedStyle(() => ({ opacity: reduce ? 1 : 0.45 + pulse.value * 0.55 }));
  const finger = useAnimatedStyle(() => ({ transform: [{ translateX: reduce ? 0 : -pulse.value * 8 }] }));

  const finish = () => {
    dismissPending();
    router.replace('/');
  };

  return (
    <Screen>
      <ScreenHeader title="Empty Recently Deleted" />
      <ContentContainer narrow>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <Text style={[styles.lead, { color: colors.text }]}>
            {pending ? `${formatBytes(pending.bytes)} comes back when you empty this album.` : 'Your space comes back when you empty this album.'}
          </Text>

          <View
            style={[styles.phone, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            accessible
            accessibilityLabel="Picture of the Photos app. Recently Deleted is under Utilities, at the very end of the page.">
            <Text style={[styles.mini, { color: colors.text3 }]}>In the Photos app, at the very end</Text>
            <Text style={[styles.utilities, { color: colors.text }]}>Utilities</Text>
            {ROWS.map((r) => {
              const on = r.label === 'Recently Deleted';
              return (
                <View key={r.label} style={[styles.row, on ? { backgroundColor: colors.accentSoft } : { opacity: 0.45 }]}>
                  {on && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderColor: colors.accent }, glow]} />}
                  <Ionicons name={r.icon} size={22} color={on ? colors.accent : colors.text2} />
                  <Text style={[styles.rowText, { color: colors.text }, on && { fontFamily: fonts.bold }]}>{r.label}</Text>
                  {on ? (
                    <Animated.View style={[styles.tap, finger]}>
                      <Ionicons name="arrow-back" size={18} color={colors.accent} />
                      <Text style={[styles.tapText, { color: colors.accent }]}>Tap this</Text>
                    </Animated.View>
                  ) : (
                    <Ionicons name="chevron-forward" size={16} color={colors.text3} />
                  )}
                </View>
              );
            })}
          </View>

          <View style={{ gap: 12 }}>
            {guide.steps.map((s, i) => (
              <View key={s} style={styles.step} accessible accessibilityLabel={`Step ${i + 1}. ${s}`}>
                <View style={[styles.num, { backgroundColor: colors.accentSoft }]}>
                  <Text style={[styles.numText, { color: colors.accent }]}>{i + 1}</Text>
                </View>
                <Text style={[styles.stepText, { color: colors.text }]}>{s}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.note, { color: colors.text2 }]}>If Photos opens straight on Recently Deleted, skip to the last step.</Text>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button testID="open-photos" label="Open Photos" onPress={openPhotos} />
          <Button variant="ghost" label="I emptied it" onPress={finish} />
        </View>
      </ContentContainer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: 20 },
  lead: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 27, textAlign: 'center' },
  phone: { borderRadius: radius.lg, borderWidth: 1, padding: 16, gap: 8 },
  mini: { fontFamily: fonts.medium, fontSize: 12.5 },
  utilities: { fontFamily: fonts.bold, fontSize: 20, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 12, borderRadius: 14 },
  ring: { borderWidth: 2.5, borderRadius: 14 },
  rowText: { flex: 1, fontFamily: fonts.medium, fontSize: 16 },
  tap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tapText: { fontFamily: fonts.bold, fontSize: 14 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: fonts.bold, fontSize: 15 },
  stepText: { flex: 1, fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  note: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 8, gap: 4 },
});
