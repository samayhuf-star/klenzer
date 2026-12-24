import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, View } from 'react-native';
import { adsSuppressed } from '../lib/platformAccess';
import Animated, { FadeIn, FadeInUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { ContentContainer } from '../components/ContentContainer';
import { CountUp } from '../components/CountUp';
import { Screen } from '../components/Screen';
import { formatBytes } from '../lib/format';
import { maybeShowInterstitial } from '../lib/ads';
import { maybeRequestReview } from '../lib/storeReview';
import { useStore } from '../lib/store';
import { fonts, MAX_FONT_SCALE, useReduceMotion, useTheme } from '../theme';

const IOS = Platform.OS === 'ios';

export default function Done() {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const { lastFreed, lifetimeFreed, pending, reminders, setReminders, isPro } = useStore();
  const [asked, setAsked] = useState(false);
  const insets = useSafeAreaInsets();
  const converting = lastFreed?.action === 'convert';

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      // The interstitial decides first. A rating prompt is only ever considered when NO ad was shown on this
      // screen (and the policy additionally enforces a post-ad cooldown, a 60-day gap and 3 per year).
      const adShown = await maybeShowInterstitial(adsSuppressed(isPro, Platform.OS), 'done');
      if (!alive) return;
      timer = setTimeout(() => {
        void maybeRequestReview({ freedBytes: lastFreed?.bytes ?? 0, itemsRemoved: lastFreed?.count ?? 0, adShownThisVisit: adShown }, 'cleanup_win');
      }, 2600);
    })();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPro]);

  const bytes = lastFreed?.bytes ?? 0;
  const count = lastFreed?.count ?? 0;
  return (
    <Screen>
      <ContentContainer narrow>
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.center}>
          <Animated.View
            entering={reduce ? FadeIn : ZoomIn.springify().damping(11).stiffness(140)}
            style={[styles.badge, { backgroundColor: colors.successSoft, shadowColor: colors.glow }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <Ionicons name="checkmark" size={72} color={colors.success} />
          </Animated.View>
          <Animated.View entering={reduce ? undefined : FadeInUp.delay(200)} style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Text style={[styles.kicker, { color: colors.accent }]} accessibilityRole="header">{converting ? 'Converted' : 'All tidy'}</Text>
            {bytes > 0 ? (
              <CountUp value={bytes} format={(n) => `${formatBytes(n)} ${converting ? 'ready to free' : IOS ? 'cleared' : 'freed'}`} style={[styles.big, { color: colors.text }]} />
            ) : (
              <Text style={[styles.big, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.title}>{count} items cleared</Text>
            )}
            <Text style={[styles.sub, { color: colors.text2 }]}>
              {converting
                ? count === 1
                  ? '1 Live Photo was converted to a still. The original is in Recently Deleted until you empty it.'
                  : `${count.toLocaleString()} Live Photos were converted to stills. Originals are in Recently Deleted until you empty it.`
                : IOS
                  ? count
                    ? `${count.toLocaleString()} ${count === 1 ? 'item is' : 'items are'} in Recently Deleted. iPhone gives the space back once you empty it. Apps cannot do that for you.`
                    : 'Temporary files removed.'
                  : !count
                    ? 'Temporary files removed.'
                    : `${count.toLocaleString()} ${count === 1 ? 'item was' : 'items were'} deleted from your device.`}
            </Text>
            {lifetimeFreed > 0 && (
              <Text style={[styles.total, { color: colors.success }]}>
                {formatBytes(lifetimeFreed)} freed with Klenzer so far
                {IOS && pending ? ` · ${formatBytes(pending.bytes)} waiting in Recently Deleted` : ''}
              </Text>
            )}
          </Animated.View>
        </View>
        {!reminders && !asked && (
          <View style={styles.ask}>
            <Text style={[styles.askText, { color: colors.text2 }]}>Want an occasional nudge to tidy up? A few reminders at most, never more than one a day.</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button variant="ghost" label="Not now" onPress={() => setAsked(true)} style={{ flex: 1 }} />
              <Button label="Remind me" onPress={async () => { await setReminders(true); setAsked(true); }} style={{ flex: 1 }} />
            </View>
          </View>
        )}
        {IOS && pending && <Button label="Empty Recently Deleted" onPress={() => router.push('/recently-deleted')} />}
        <Button variant="light" label="Done" onPress={() => router.replace('/')} />
      </View>
      </ContentContainer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 132, height: 132, borderRadius: 66, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.45, shadowRadius: 30, shadowOffset: { width: 0, height: 10 } },
  kicker: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.4, textTransform: 'uppercase' },
  big: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.6, textAlign: 'center', fontVariant: ['tabular-nums'] },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 340 },
  ask: { gap: 12 },
  askText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  total: { fontFamily: fonts.semi, fontSize: 14, marginTop: 4, textAlign: 'center' },
});
