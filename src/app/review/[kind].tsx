import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/AppText';
import { Button } from '../../components/Button';
import { ContentContainer } from '../../components/ContentContainer';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { safeHaptic } from '../../lib/feedback';
import { Screen } from '../../components/Screen';
import { ScreenHeader } from '../../components/ScreenHeader';
import { formatBytes, formatDate, formatDuration } from '../../lib/format';
import { fullBytes, sumFull } from '../../lib/itemBytes';
import { dupExtras, Item } from '../../lib/scanner';
import { showRewardedForConvert } from '../../lib/ads';
import { hasProFeatures } from '../../lib/platformAccess';
import { useStore } from '../../lib/store';
import { fonts, MIN_TARGET, radius, useTheme } from '../../theme';
import type { ThemePalette } from '../../theme';

const COPY = {
  duplicates: { title: 'Duplicates and near-identical', help: 'Photos taken at the same moment with the same dimensions. The largest file in each set stays selected to keep. Tap any photo to change it. Nothing is deleted until you confirm.' },
  screenshots: { title: 'Screenshots', help: 'Nothing is selected by default. Tap the ones you want to clear. Your phone asks before anything is deleted.' },
  videos: { title: 'Large videos', help: 'Videos over 25 MB, biggest first. Nothing is selected by default.' },
  live: { title: 'Live Photos', help: 'Convert to still keeps the photo and removes the motion clip, after you confirm. Delete removes the Live Photo. Nothing is selected by default.' },
} as const;
type Kind = keyof typeof COPY;

export default function Review() {
  const { kind: raw } = useLocalSearchParams<{ kind: string }>();
  const kind = (raw in COPY ? raw : 'screenshots') as Kind;
  const { result, startClean, startConvert, isPro, freeLeft, access } = useStore();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const layout = useResponsiveLayout();
  // Wide windows (iPad / Mac): a centered column and a denser grid, so thumbnails never stretch.
  const width = Math.min(windowWidth, layout.contentMaxWidth);
  const [videoBytes, setVideoBytes] = useState<Map<string, number>>(new Map());

  const groups = useMemo(() => result?.duplicates ?? [], [result]);
  const flat: Item[] = useMemo(
    () => (kind === 'duplicates' ? groups.flatMap((g) => g.items) : kind === 'screenshots' ? result?.screenshots ?? [] : kind === 'live' ? result?.livePhotos ?? [] : result?.largeVideos ?? []),
    [kind, groups, result],
  );

  useEffect(() => {
    if (kind !== 'live' || Platform.OS !== 'ios' || !flat.length) return;
    let alive = true;
    import('live-photo-convert')
      .then(({ pairedVideoSizes }) => pairedVideoSizes(flat.map((i) => i.id)))
      .then((rows) => {
        if (!alive) return;
        setVideoBytes(new Map(rows.map((r) => [r.id, r.videoBytes])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [kind, flat]);

  const [sel, setSel] = useState<Set<string>>(() => new Set(kind === 'duplicates' ? groups.flatMap((g) => dupExtras(g).map((i) => i.id)) : []));
  const chosen = useMemo(() => flat.filter((i) => sel.has(i.id)), [flat, sel]);
  const bytes = sumFull(chosen);
  const chosenVideoBytes = chosen.reduce((n, i) => n + (videoBytes.get(i.id) ?? 0), 0);

  const toggle = useCallback((id: string) => {
    safeHaptic('select');
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  const allSelected = flat.length > 0 && chosen.length === flat.length;
  const selectAll = () => setSel(allSelected ? new Set() : new Set(flat.map((i) => i.id)));

  const doDelete = () => {
    const wipesGroup = kind === 'duplicates' && groups.some((g) => g.items.length > 0 && g.items.every((i) => sel.has(i.id)));
    const go = () => startClean([{ kind, items: chosen }]);
    if (wipesGroup) {
      Alert.alert('Delete every copy?', 'At least one set has all of its photos selected, so no copy would be kept.', [
        { text: 'Go back', style: 'cancel' },
        { text: 'Delete anyway', style: 'destructive', onPress: go },
      ]);
    } else go();
  };

  const doConvert = () => {
    if (access === 'limited') {
      Alert.alert('Full photo access needed', 'Converting a Live Photo needs access to your whole library.');
      return;
    }
    Alert.alert('Convert to still?', 'Klenzer keeps the photo and removes the motion clip after you confirm. The original goes to Recently Deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: () => startConvert(chosen, chosenVideoBytes) },
    ]);
  };

  const gap = 6;
  const cols = layout.isExtraWide ? 6 : layout.isWide ? 4 : 3;
  const cell = (width - 40 - gap * (cols - 1)) / cols;
  const limitLabel = !hasProFeatures(isPro, Platform.OS) && freeLeft <= 0 && chosen.length > 0;

  const removable = kind === 'duplicates' ? groups.flatMap(dupExtras) : flat;
  const header = (
    <View style={{ gap: 12, paddingBottom: 14 }}>
      {flat.length > 0 && (
        <Text style={styles.total}>
          {removable.length.toLocaleString()} {removable.length === 1 ? 'item' : 'items'}{sumFull(removable) > 0 ? ` · ${formatBytes(sumFull(removable))}` : ''}
        </Text>
      )}
      <Text style={styles.help}>{COPY[kind].help}</Text>
      {kind !== 'duplicates' && (
        <Pressable onPress={selectAll} accessibilityRole="button" accessibilityLabel={allSelected ? 'Deselect all' : `Select all ${flat.length}`} style={styles.selAll}>
          <Text style={styles.selAllText}>{allSelected ? 'Deselect all' : `Select all ${flat.length.toLocaleString()}`}</Text>
        </Pressable>
      )}
    </View>
  );

  const renderThumb = (i: Item, size: number, badge?: string) => (
    <Thumb key={i.id} item={i} size={size} selected={sel.has(i.id)} onPress={() => toggle(i.id)} badge={badge} showVideo={kind === 'videos'} />
  );

  return (
    <Screen>
      <ScreenHeader title={COPY[kind].title} />
      <ContentContainer>
      {kind === 'duplicates' ? (
        <FlatList
          data={groups}
          keyExtractor={(g) => g.key}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: kind === 'duplicates' ? 160 : 220 }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          renderItem={({ item: g }) => (
            <View style={styles.group}>
              <Text style={styles.groupMeta} accessibilityRole="header">{formatDate(g.items[0].creationTime)} · {g.items.length} similar</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
                {g.items.map((i, k) => renderThumb(i, (width - 40 - 32 - gap * 2) / 3, k === 0 ? 'Best' : undefined))}
              </View>
            </View>
          )}
        />
      ) : (
        <FlatList
          key={kind}
          data={flat}
          numColumns={cols}
          keyExtractor={(i) => i.id}
          ListHeaderComponent={header}
          columnWrapperStyle={{ gap }}
          ItemSeparatorComponent={() => <View style={{ height: gap }} />}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: kind === 'live' ? 230 : 170 }}
          initialNumToRender={18}
          windowSize={7}
          renderItem={({ item }) => renderThumb(item, cell)}
        />
      )}
      </ContentContainer>

      <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }, layout.isWide && { alignSelf: 'center', width: '100%', maxWidth: layout.narrowMaxWidth + 80, left: undefined, right: undefined }]}>
        {kind === 'live' && Platform.OS === 'ios' && (
          <>
            <Button
              variant="light"
              disabled={chosen.length === 0}
              icon={<Ionicons name="aperture" size={18} color={colors.text} />}
              label={chosen.length ? `Convert to still${chosenVideoBytes ? ` · ${formatBytes(chosenVideoBytes)}` : ''}` : 'Select items to convert'}
              onPress={doConvert}
              accessibilityLabel="Convert to still"
            />
            {!hasProFeatures(isPro, Platform.OS) && (
              <Button
                variant="ghost"
                disabled={chosen.length === 0}
                label="Watch a short ad · unlock convert for 24h"
                onPress={() => {
                  void (async () => {
                    const r = await showRewardedForConvert(false);
                    if (r === 'granted') doConvert();
                    else if (r === 'unavailable') Alert.alert('Ad unavailable', 'Try again later or unlock Pro for unlimited convert.');
                  })();
                }}
              />
            )}
          </>
        )}
        <Button
          variant="danger"
          disabled={chosen.length === 0}
          icon={<Ionicons name="trash" size={19} color="#fff" />}
          label={limitLabel ? 'Continue with Pro' : chosen.length ? `Delete ${chosen.length.toLocaleString()}${bytes ? ` · ${formatBytes(bytes)}` : ''}` : 'Select items to delete'}
          onPress={doDelete}
        />
        <Text style={styles.barNote}>
          {Platform.OS === 'ios'
            ? 'Your iPhone asks you to confirm. Nothing is deleted until you agree.'
            : 'Android asks you to confirm. Deleted items cannot be restored by Klenzer.'}
        </Text>
      </View>
    </Screen>
  );
}

function Thumb({ item, size, selected, onPress, badge, showVideo }: { item: Item; size: number; selected: boolean; onPress: () => void; badge?: string; showVideo?: boolean }) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${badge === 'Best' ? 'Best copy, ' : ''}${item.filename}${showVideo ? `, ${formatDuration(item.duration)}` : ''}${fullBytes(item) ? `, ${formatBytes(fullBytes(item))}` : ''}`}
      accessibilityHint="Double tap to select or deselect"
      style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.track }}>
      <Image source={{ uri: item.uri }} recyclingKey={item.id} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} />
      {selected && <View style={[StyleSheet.absoluteFill, { backgroundColor: `${colors.accent}47` }]} />}
      <View style={[styles.check, selected && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
        {selected && <Ionicons name="checkmark" size={14} color={isDark ? '#070A16' : '#FFFFFF'} />}
      </View>
      {badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
      {(showVideo || fullBytes(item) > 0) && (
        <View style={styles.meta}>
          <Text style={styles.metaText}>
            {showVideo ? `${formatDuration(item.duration)} · ` : ''}
            {fullBytes(item) ? formatBytes(fullBytes(item)) : ''}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const makeStyles = (colors: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    total: { fontFamily: fonts.bold, fontSize: 20, color: colors.text, fontVariant: ['tabular-nums'] },
    help: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.text2 },
    selAll: { alignSelf: 'flex-start', minHeight: MIN_TARGET, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
    selAllText: { fontFamily: fonts.semi, fontSize: 14, color: colors.accent },
    group: { backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, padding: 16, gap: 10 },
    groupMeta: { fontFamily: fonts.semi, fontSize: 13, color: colors.text2 },
    check: { position: 'absolute', top: 7, right: 7, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: 'rgba(11,18,32,0.35)', alignItems: 'center', justifyContent: 'center' },
    badge: { position: 'absolute', top: 7, left: 7, backgroundColor: colors.success, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
    badgeText: { fontFamily: fonts.bold, fontSize: 11, color: isDark ? '#070A16' : '#FFFFFF' },
    meta: { position: 'absolute', left: 6, bottom: 6, backgroundColor: colors.scrim, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 2 },
    metaText: { fontFamily: fonts.semi, fontSize: 11, color: '#FFFFFF' },
    bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 8, backgroundColor: colors.dock, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
    barNote: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.text3, textAlign: 'center' },
  });
