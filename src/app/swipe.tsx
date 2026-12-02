import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PastelScreen } from '../components/PastelScreen';
import { PressableScale } from '../components/PressableScale';
import { Sheep } from '../components/Sheep';
import { formatBytes } from '../lib/format';
import type { Item } from '../lib/scanner';
import { SWIPE_CUES, SWIPE_EMPTY, swipeDeck, swipeEmptyState, type SwipePhoto } from '../lib/swipe-deck';
import { useStore } from '../lib/store';
import { colors, fonts, radius, shadow } from '../theme';

export default function SwipeOrganize() {
  const { result } = useStore();
  return <SwipeBody key={result?.scannedAt ?? 'none'} />;
}

function SwipeBody() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { result, scanning, scan, cancelScan, startClean } = useStore();
  const deck = useMemo(() => swipeDeck(result), [result]);
  const [cursor, setCursor] = useState(0);
  const [review, setReview] = useState<SwipePhoto[]>([]);
  const remaining = Math.max(0, deck.length - cursor);
  const finished = !!result && deck.length > 0 && remaining === 0 && !scanning;
  const mode = finished ? 'done' : swipeEmptyState(!!result, remaining, scanning);
  const current = deck[cursor];
  const sheepSize = width < 380 ? 168 : 200;

  const decide = (direction: 'left' | 'right') => {
    if (!current) return;
    if (direction === 'left') setReview((items) => [...items, current]);
    setCursor((n) => n + 1);
  };

  const confirmReview = () => {
    if (!review.length) return;
    Alert.alert(
      `Review ${review.length} ${review.length === 1 ? 'photo' : 'photos'}?`,
      'Nothing is deleted until you confirm, and your phone asks again before they go.',
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Delete these',
          style: 'destructive',
          onPress: () => {
            const kinds = ['duplicates', 'screenshots', 'live'] as const;
            const plan = kinds
              .map((kind) => ({ kind, items: review.filter((item) => item.kind === kind) as unknown as Item[] }))
              .filter((row) => row.items.length);
            startClean(plan);
            setReview([]);
          },
        },
      ],
    );
  };

  return (
    <PastelScreen>
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <PressableScale onPress={() => router.back()} accessibilityLabel="Back" style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </PressableScale>
        <Text style={styles.title}>Swipe to organize</Text>
        <View style={{ width: 44 }} />
      </View>

      {mode === 'done' ? (
        <View style={[styles.emptyWrap, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.halo}>
            <Sheep mood="celebrating" size={sheepSize} />
          </View>
          <Text style={styles.headline}>All sorted for now</Text>
          <Text style={styles.body}>
            {review.length
              ? `${review.length} ${review.length === 1 ? 'photo is' : 'photos are'} set aside. They stay until you confirm a delete.`
              : 'Everything you saw was kept. Nothing was deleted.'}
          </Text>
          {review.length > 0 && <Button variant="danger" label={`Review ${review.length} to delete`} onPress={confirmReview} />}
        </View>
      ) : mode !== 'deck' ? (
        <View style={[styles.emptyWrap, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.halo}>
            <Sheep mood={mode === 'scanning' ? 'scanning' : 'happy'} size={sheepSize} />
          </View>
          <Text style={styles.headline}>{mode === 'scanning' ? 'Looking through your library' : SWIPE_EMPTY.title}</Text>
          <Text style={styles.body}>{mode === 'scanning' ? 'Scanning stays free. Nothing is deleted while this runs.' : SWIPE_EMPTY.body}</Text>
          <View style={styles.cues}>
            {SWIPE_CUES.map((cue) => (
              <View key={cue.id} style={styles.cue}>
                <Text style={styles.cueText}>{cue.label}</Text>
              </View>
            ))}
          </View>
          <Button
            label={mode === 'scanning' ? 'Cancel scan' : SWIPE_EMPTY.cta}
            onPress={mode === 'scanning' ? cancelScan : () => void scan()}
          />
        </View>
      ) : (
        <View style={[styles.deckWrap, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.count}>{deck.length - cursor} left · {review.length} set aside</Text>
          {current && <SwipeCard key={current.id} photo={current} width={Math.min(width - 48, 420)} onSwipe={decide} />}
          <View style={styles.actions}>
            <PressableScale onPress={() => decide('left')} style={[styles.action, styles.review]} accessibilityLabel="Swipe left to review">
              <Ionicons name="arrow-back" size={18} color={colors.blue} />
              <Text style={styles.actionText}>Review</Text>
            </PressableScale>
            <PressableScale onPress={() => decide('right')} style={[styles.action, styles.keep]} accessibilityLabel="Swipe right to keep">
              <Text style={[styles.actionText, { color: colors.mintDeep }]}>Keep</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.mintDeep} />
            </PressableScale>
          </View>
          {review.length > 0 && <Button variant="danger" label={`Review ${review.length} to delete`} onPress={confirmReview} />}
        </View>
      )}

    </PastelScreen>
  );
}

function SwipeCard({ photo, width, onSwipe }: { photo: SwipePhoto; width: number; onSwipe: (direction: 'left' | 'right') => void }) {
  const x = useSharedValue(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 8,
        onPanResponderMove: (_, gesture) => {
          // Reanimated shared values move by assignment.
          // eslint-disable-next-line react-hooks/immutability
          x.value = gesture.dx;
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx > 90) onSwipe('right');
          else if (gesture.dx < -90) onSwipe('left');
          // eslint-disable-next-line react-hooks/immutability
          else x.value = withSpring(0);
        },
      }),
    [onSwipe, x],
  );
  const motion = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${x.value / 18}deg` }],
  }));
  return (
    <Animated.View style={[styles.card, { width, height: width * 1.05 }, motion]} {...pan.panHandlers}>
      <Image source={{ uri: photo.uri }} style={styles.photo} contentFit="cover" />
      <View style={styles.caption}>
        <Text style={styles.filename} numberOfLines={1}>{photo.filename}</Text>
        <Text style={styles.meta}>{photo.size ? formatBytes(photo.size) : photo.kind}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  emptyWrap: { flex: 1, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', gap: 12 },
  halo: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    paddingVertical: 12,
    backgroundColor: 'rgba(255,251,255,0.72)',
    ...shadow,
  },
  headline: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.ink, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink2, textAlign: 'center', maxWidth: 340 },
  cues: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginVertical: 6 },
  cue: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8, ...shadow },
  cueText: { fontFamily: fonts.semi, fontSize: 13, color: colors.ink },
  deckWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 20, gap: 14, justifyContent: 'center' },
  count: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink2 },
  card: { borderRadius: 28, overflow: 'hidden', backgroundColor: colors.card, ...shadow },
  photo: { width: '100%', height: '82%' },
  caption: { flex: 1, paddingHorizontal: 14, justifyContent: 'center' },
  filename: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.ink3, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 12, width: '100%' },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 22, paddingVertical: 14, ...shadow },
  review: { backgroundColor: colors.blueSoft },
  keep: { backgroundColor: colors.mintSoft },
  actionText: { fontFamily: fonts.bold, fontSize: 16, color: colors.blue },
});
