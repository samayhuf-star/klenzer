import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { CountUp } from '../components/CountUp';
import { PastelScreen } from '../components/PastelScreen';
import { Sheep } from '../components/Sheep';
import { formatBytes } from '../lib/format';
import { maybeShowInterstitial } from '../lib/ads';
import { useStore } from '../lib/store';
import { colors, fonts } from '../theme';

const IOS = Platform.OS === 'ios';

export default function Done() {
  const { lastFreed, lifetimeFreed, pending, openPhotos, reminders, setReminders, isPro } = useStore();
  const [asked, setAsked] = useState(false);
  const insets = useSafeAreaInsets();
  const converting = lastFreed?.action === 'convert';

  useEffect(() => {
    void maybeShowInterstitial(isPro, 'done');
  }, [isPro]);

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const t = setTimeout(async () => {
      try {
        if (await StoreReview.hasAction()) await StoreReview.requestReview();
      } catch {}
    }, 2600);
    return () => clearTimeout(t);
  }, []);

  const bytes = lastFreed?.bytes ?? 0;
  const count = lastFreed?.count ?? 0;
  return (
    <PastelScreen>
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.center}>
          <Sheep mood="light" size={190} />
          <Animated.View entering={FadeInUp.delay(200)} style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Text style={styles.kicker}>{converting ? 'Feeling light' : 'All tidy'}</Text>
            {bytes > 0 ? (
              <CountUp value={bytes} format={(n) => `${formatBytes(n)} ${converting ? 'ready to free' : IOS ? 'cleared' : 'freed'}`} style={styles.big} />
            ) : (
              <Text style={styles.big}>{count} items cleared</Text>
            )}
            <Text style={styles.sub}>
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
              <Text style={styles.total}>
                {formatBytes(lifetimeFreed)} freed with Klenzer so far
                {IOS && pending ? ` · ${formatBytes(pending.bytes)} waiting in Recently Deleted` : ''}
              </Text>
            )}
          </Animated.View>
        </View>
        {!reminders && !asked && (
          <View style={styles.ask}>
            <Text style={styles.askText}>Want an occasional nudge to tidy up? A few reminders at most, never more than one a day.</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button variant="ghost" label="Not now" onPress={() => setAsked(true)} style={{ flex: 1 }} />
              <Button label="Remind me" onPress={async () => { await setReminders(true); setAsked(true); }} style={{ flex: 1 }} />
            </View>
          </View>
        )}
        {IOS && pending && <Button label="Open Recently Deleted" onPress={openPhotos} />}
        <Button variant="light" label="Done" onPress={() => router.replace('/')} />
      </View>
    </PastelScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.4, color: colors.blue, textTransform: 'uppercase' },
  big: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.ink, letterSpacing: -0.6, textAlign: 'center' },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink2, textAlign: 'center', maxWidth: 340 },
  ask: { gap: 12 },
  askText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink2, textAlign: 'center' },
  total: { fontFamily: fonts.semi, fontSize: 14, color: colors.mintDeep, marginTop: 4, textAlign: 'center' },
});
