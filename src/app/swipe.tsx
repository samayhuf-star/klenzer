import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { ContentContainer } from '../components/ContentContainer';
import { PressableScale } from '../components/PressableScale';
import { Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { cue } from '../lib/feedback';
import { formatBytes } from '../lib/format';
import type { Item } from '../lib/scanner';
import {
  applySwipe,
  collectLibraryPhotos,
  emptySwipeProgress,
  SWIPE_CUES,
  SWIPE_EMPTY,
  swipeScreenMode,
  undoSwipe,
  type SwipePhoto,
  type SwipeProgress,
} from '../lib/swipe-deck';
import { useStore } from '../lib/store';
import { fonts, radius, useElevation, useReduceMotion, useTheme } from '../theme';
import type { ThemePalette } from '../theme';

export default function SwipeOrganize() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const layout = useResponsiveLayout();
  const narrowWidth = layout.narrowMaxWidth;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { access, requestAccess, openSettings, startClean } = useStore();
  const [photos, setPhotos] = useState<SwipePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<SwipeProgress>(emptySwipeProgress);
  const mode = swipeScreenMode({ denied, loading, count: photos.length });
  const current = photos[progress.cursor];
  const finished = mode === 'deck' && progress.cursor >= photos.length;
  const reviewPhotos = photos.filter((photo) => progress.reviewIds.includes(photo.id));

  const load = useCallback(async (reset = false) => {
    if (reset) {
      setLoading(true);
      setFailed(false);
      setDenied(false);
    }
    let next = access;
    if (next === 'unknown' || next === 'denied') next = await requestAccess();
    if (next !== 'granted' && next !== 'limited') {
      setDenied(true);
      setPhotos([]);
      setLoading(false);
      return;
    }
    try {
      const loaded = await collectLibraryPhotos({
        getPage: async (after) => {
          const page = await MediaLibrary.getAssetsAsync({
            first: 30,
            after,
            mediaType: 'photo',
            sortBy: [[MediaLibrary.SortBy.creationTime, false]],
          });
          return {
            assets: page.assets.map((asset) => ({ id: asset.id, uri: asset.uri, filename: asset.filename })),
            hasNextPage: page.hasNextPage,
            endCursor: page.endCursor,
          };
        },
        localUri: async (id) => {
          try {
            const info = await Promise.race([
              MediaLibrary.getAssetInfoAsync(id, { shouldDownloadFromNetwork: false }),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
            ]);
            return info?.localUri ?? null;
          } catch {
            return null;
          }
        },
      });
      setPhotos(loaded);
      setProgress(emptySwipeProgress());
    } catch {
      setFailed(true);
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  }, [access, requestAccess]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const decide = (direction: 'left' | 'right') => {
    if (!current) return;
    cue('swipe');
    setProgress((state) => applySwipe(state, current.id, direction));
  };

  const undo = () => {
    cue('swipe');
    setProgress((state) => undoSwipe(state));
  };

  const confirmReview = () => {
    if (!reviewPhotos.length) return;
    Alert.alert(
      `Review ${reviewPhotos.length} ${reviewPhotos.length === 1 ? 'photo' : 'photos'}?`,
      'Nothing is deleted until you confirm, and your phone asks again before they go.',
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Delete these',
          style: 'destructive',
          onPress: () => {
            startClean([{ kind: 'screenshots', items: reviewPhotos as unknown as Item[] }]);
            setProgress((state) => ({ ...state, reviewIds: [] }));
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <ScreenHeader title="Swipe to organize" />
      <ContentContainer narrow>
      {finished ? (
        <View style={[styles.emptyWrap, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.halo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Ionicons name="checkmark-circle" size={84} color={colors.success} />
          </View>
          <Text style={styles.headline} accessibilityRole="header">All sorted for now</Text>
          <Text style={styles.body}>
            {reviewPhotos.length
              ? `${reviewPhotos.length} ${reviewPhotos.length === 1 ? 'photo is' : 'photos are'} set aside. They stay until you confirm a delete.`
              : 'Everything you saw was kept. Nothing was deleted.'}
          </Text>
          {progress.steps.length > 0 && <Button variant="ghost" label="Undo last swipe" onPress={undo} />}
          {reviewPhotos.length > 0 && <Button variant="danger" label={`Review ${reviewPhotos.length} to delete`} onPress={confirmReview} />}
        </View>
      ) : mode !== 'deck' ? (
        <View style={[styles.emptyWrap, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.halo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Ionicons name={mode === 'loading' ? 'images' : denied ? 'lock-closed' : 'albums'} size={72} color={colors.accent} />
          </View>
          <Text style={styles.headline} accessibilityRole="header">
            {denied ? 'Photo access is off' : failed ? 'Photos did not open' : mode === 'loading' ? 'Opening your photos' : SWIPE_EMPTY.title}
          </Text>
          <Text style={styles.body}>
            {denied
              ? 'Swipe needs to read photos on this device. Nothing is uploaded, and nothing is deleted until you confirm.'
              : failed
                ? 'The photo library did not answer. You can try again. Nothing was deleted.'
                : mode === 'loading'
                  ? 'Pulling the newest photos on this device. This does not delete anything.'
                  : SWIPE_EMPTY.body}
          </Text>
          {mode !== 'loading' && (
            <View style={styles.cues}>
              {SWIPE_CUES.map((cue) => (
                <View key={cue.id} style={styles.cue}>
                  <Text style={styles.cueText}>{cue.label}</Text>
                </View>
              ))}
            </View>
          )}
          <Button
            label={denied ? 'Allow photo access' : failed || mode === 'empty' ? SWIPE_EMPTY.cta : 'One moment'}
            onPress={denied ? openSettings : () => void load(true)}
            busy={mode === 'loading'}
            disabled={mode === 'loading'}
          />
        </View>
      ) : (
        <View style={[styles.deckWrap, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.count} accessibilityLiveRegion="polite">{photos.length - progress.cursor} left · {progress.reviewIds.length} set aside</Text>
          {current && <SwipeCard key={current.id} photo={current} width={Math.min(width - 48, 420, narrowWidth - 40)} onSwipe={decide} styles={styles} />}
          <View style={styles.actions}>
            <PressableScale onPress={() => decide('left')} style={[styles.action, styles.review]} accessibilityLabel="Set aside for review" accessibilityHint="Marks this photo for review before any delete">
              <Ionicons name="arrow-back" size={18} color={colors.accent} />
              <Text style={styles.actionText}>Review</Text>
            </PressableScale>
            <PressableScale onPress={() => decide('right')} style={[styles.action, styles.keep]} accessibilityLabel="Keep photo" accessibilityHint="Keeps this photo and shows the next one">
              <Text style={[styles.actionText, { color: colors.success }]}>Keep</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.success} />
            </PressableScale>
          </View>
          {progress.steps.length > 0 && <Button variant="ghost" label="Undo" onPress={undo} />}
          {reviewPhotos.length > 0 && <Button variant="danger" label={`Review ${reviewPhotos.length} to delete`} onPress={confirmReview} />}
        </View>
      )}
      </ContentContainer>
    </Screen>
  );
}

function SwipeCard({ photo, width, onSwipe, styles }: { photo: SwipePhoto; width: number; onSwipe: (direction: 'left' | 'right') => void; styles: ReturnType<typeof makeStyles> }) {
  const { colors } = useTheme();
  const elevation = useElevation('raised');
  const reduce = useReduceMotion();
  const x = useSharedValue(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 8,
        onPanResponderMove: (_, gesture) => {
          // eslint-disable-next-line react-hooks/immutability
          x.value = gesture.dx;
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx > 90) onSwipe('right');
          else if (gesture.dx < -90) onSwipe('left');
          // eslint-disable-next-line react-hooks/immutability
          else x.value = reduce ? 0 : withSpring(0);
        },
      }),
    [onSwipe, x, reduce],
  );
  const motion = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: reduce ? '0deg' : `${x.value / 18}deg` }],
  }));
  const reviewStamp = useAnimatedStyle(() => ({ opacity: x.value < -24 ? Math.min(1, -x.value / 120) : 0 }));
  const keepStamp = useAnimatedStyle(() => ({ opacity: x.value > 24 ? Math.min(1, x.value / 120) : 0 }));
  return (
    <Animated.View style={[styles.card, elevation, { width, height: width * 1.05 }, motion]} {...pan.panHandlers} accessible accessibilityLabel={`${photo.filename}, ${photo.size ? formatBytes(photo.size) : 'on this device'}`} accessibilityHint="Swipe right to keep, left to set aside. Or use the Keep and Review buttons.">
      <Image source={{ uri: photo.uri }} style={styles.photo} contentFit="cover" />
      <Animated.View style={[styles.stamp, styles.stampLeft, reviewStamp]}>
        <Text style={styles.stampText}>Review</Text>
      </Animated.View>
      <Animated.View style={[styles.stamp, styles.stampRight, keepStamp]}>
        <Text style={[styles.stampText, { color: colors.success }]}>Keep</Text>
      </Animated.View>
      <View style={styles.caption}>
        <Text style={styles.filename} numberOfLines={1}>{photo.filename}</Text>
        <Text style={styles.meta}>{photo.size ? formatBytes(photo.size) : 'On this device'}</Text>
      </View>
    </Animated.View>
  );
}

const makeStyles = (colors: ThemePalette) =>
  StyleSheet.create({
    emptyWrap: { flex: 1, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', gap: 12 },
    halo: { width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
    headline: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.text, textAlign: 'center' },
    body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.text2, textAlign: 'center', maxWidth: 340 },
    cues: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginVertical: 6 },
    cue: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
    cueText: { fontFamily: fonts.semi, fontSize: 13, color: colors.text },
    deckWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 20, gap: 14, justifyContent: 'center' },
    count: { fontFamily: fonts.semi, fontSize: 14, color: colors.text2, fontVariant: ['tabular-nums'] },
    card: { borderRadius: 28, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1 },
    photo: { width: '100%', height: '82%' },
    caption: { flex: 1, paddingHorizontal: 14, justifyContent: 'center' },
    filename: { fontFamily: fonts.semi, fontSize: 15, color: colors.text },
    meta: { fontFamily: fonts.body, fontSize: 13, color: colors.text2, marginTop: 2 },
    actions: { flexDirection: 'row', gap: 12, width: '100%' },
    action: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 22, paddingVertical: 14, borderWidth: 1, borderColor: colors.cardBorder },
    review: { backgroundColor: colors.accentSoft },
    keep: { backgroundColor: colors.successSoft },
    actionText: { fontFamily: fonts.bold, fontSize: 16, color: colors.accent },
    stamp: { position: 'absolute', top: 18, borderWidth: 3, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: colors.card },
    stampLeft: { left: 16, borderColor: colors.accent },
    stampRight: { right: 16, borderColor: colors.success },
    stampText: { fontFamily: fonts.bold, fontSize: 16, color: colors.accent },
  });
