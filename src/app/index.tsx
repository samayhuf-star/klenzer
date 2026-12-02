import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { CountUp } from '../components/CountUp';
import { PastelScreen } from '../components/PastelScreen';
import { PressableScale } from '../components/PressableScale';
import { Sheep } from '../components/Sheep';
import { SpeechBubble } from '../components/SpeechBubble';
import { formatBytes } from '../lib/format';
import { FREE_DAILY_ACTIONS, remainingLine } from '../lib/gating';
import { KINDS } from '../lib/kinds';
import { mascotHook, mascotMood, usedRatio } from '../lib/mascot';
import { HOME_BANNER_TITLE, postScanHeadline, showStorageBanner, speechLine } from '../lib/paywall';
import { reclaimableBytes } from '../lib/reclaim';
import { dupExtraCount, dupExtras, dupReclaimable, sum } from '../lib/scanner';
import { useStore } from '../lib/store';
import { colors, fonts, radius, shadow } from '../theme';

const BUBBLE_KEY = 'klenzer.bubble.dismissed.v1';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const {
    disk, access, canAskAgain, requestAccess, openSettings, manageLimited, scanning, progress, result, scan, cancelScan,
    lifetimeFreed, lifetimeItems, refreshDisk, tempSize, startClean, pending, dismissPending, openPhotos, isPro, freeLeft,
  } = useStore();
  const [dismissedBubbles, setDismissedBubbles] = useState<string[]>([]);
  const [dismissedScanAt, setDismissedScanAt] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      refreshDisk();
      const t = setInterval(refreshDisk, 5000);
      return () => clearInterval(t);
    }, [refreshDisk]),
  );

  useEffect(() => {
    AsyncStorage.getItem(BUBBLE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) setDismissedBubbles(parsed.filter((x) => typeof x === 'string'));
      })
      .catch(() => {});
  }, []);

  const ratio = usedRatio(disk.used, disk.total);
  const limitReached = !isPro && freeLeft <= 0;
  const mood = mascotMood(ratio, limitReached);
  const reclaim = reclaimableBytes(result);
  const showPostScan = !!result && !scanning && !isPro && reclaim > 0 && dismissedScanAt !== result.scannedAt;
  const bubble = speechLine({
    isPro,
    mood,
    limitReached,
    hasScan: !!result && !scanning,
    showingPostScan: showPostScan,
    dismissed: dismissedBubbles,
  });
  const banner = showStorageBanner(ratio, isPro);
  const sheepSize = Math.min(200, Math.max(132, width * 0.46));
  const denied = access === 'denied';
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const phase = progress?.phase === 'measuring' ? 'Measuring file sizes' : 'Reading your library';

  const dismissBubble = (id: string) => {
    setDismissedBubbles((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      AsyncStorage.setItem(BUBBLE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const openPaywall = (placement: string) => {
    router.push({ pathname: '/paywall', params: { placement } });
  };

  return (
    <PastelScreen>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 28, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.brandText}>Klenzer</Text>
          <PressableScale onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={styles.gear}>
            <Ionicons name="settings-outline" size={22} color={colors.ink} />
          </PressableScale>
        </View>

        <Animated.View entering={FadeInDown.duration(500)} style={[styles.card, styles.hero]}>
          <Sheep mood={mood} size={sheepSize} />
          <Text style={styles.hook}>{mascotHook(mood)}</Text>
          <CountUp value={disk.free} format={(n) => formatBytes(n)} style={styles.big} />
          <Text style={styles.sub}>free of {formatBytes(disk.total, 0)} · {disk.total ? `${Math.round(ratio * 100)}% used` : 'checking storage'}</Text>
          {!isPro && <Text style={styles.allowance}>{remainingLine(freeLeft)} · {FREE_DAILY_ACTIONS} a day</Text>}
          {isPro && <Text style={styles.allowance}>Pro · unlimited cleanups</Text>}
        </Animated.View>

        {banner && (
          <PressableScale testID="home-banner" onPress={() => openPaywall('home-banner')} style={styles.banner} accessibilityLabel={HOME_BANNER_TITLE}>
            <Sheep mood="heavy" size={72} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>{HOME_BANNER_TITLE}</Text>
              <Text style={styles.bannerBody}>Storage is high. Pro removes the daily limit.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.blue} />
          </PressableScale>
        )}

        {bubble && (
          <SpeechBubble text={bubble.text} onDismiss={() => dismissBubble(bubble.id)} onPress={() => openPaywall('speech-bubble')} />
        )}

        {denied && (
          <Notice icon="lock-closed" tone="amber" title="Photo access is off" body="Klenzer needs to read your photo library to find clutter. Photos never leave your device.">
            <Button variant="light" label={canAskAgain ? 'Allow access' : 'Open Settings'} onPress={canAskAgain ? requestAccess : openSettings} />
          </Notice>
        )}
        {access === 'limited' && (
          <Notice icon="images" tone="blue" title="Limited photo access" body="Klenzer can only see the photos you selected, so results may be incomplete.">
            <Button variant="light" label="Choose more photos" onPress={manageLimited} />
          </Notice>
        )}
        {pending && Platform.OS === 'ios' && (
          <Notice icon="trash-bin" tone="amber" title={`${formatBytes(pending.bytes)} still in Recently Deleted`} body="iPhone only frees this space once Recently Deleted is emptied, and apps cannot do that for you. Tap below, unlock with Face ID, then Select, then Delete All.">
            <Button variant="light" label="Open Recently Deleted" onPress={openPhotos} />
            <Button variant="ghost" label="I emptied it" onPress={dismissPending} />
          </Notice>
        )}

        {scanning ? (
          <Animated.View entering={FadeInDown} style={[styles.card, { marginTop: 16 }]}>
            <Text style={styles.cardTitle} accessibilityLiveRegion="polite">{phase}</Text>
            <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
              <View style={[styles.barFill, { width: `${Math.max(4, pct)}%` }]} />
            </View>
            <Text style={styles.sub}>{pct}% · {progress?.done.toLocaleString()} of {progress?.total.toLocaleString()} items</Text>
            <Text style={styles.note}>You can leave Klenzer open. Scanning stays free, and nothing is deleted.</Text>
            <Button variant="ghost" label="Cancel scan" onPress={cancelScan} style={{ marginTop: 8 }} />
          </Animated.View>
        ) : (
          <Button
            label={result ? 'Scan again' : 'Scan my library'}
            icon={<Ionicons name="sparkles" size={20} color="#fff" />}
            onPress={scan}
            style={{ marginTop: 18 }}
            accessibilityLabel={result ? 'Scan library again' : 'Scan my photo library'}
          />
        )}

        {showPostScan && (
          <View style={[styles.card, styles.post]} testID="post-scan">
            <Text style={styles.postKicker}>From this scan</Text>
            <Text style={styles.postTitle}>{postScanHeadline(formatBytes(reclaim))}</Text>
            <Text style={styles.note}>Unlock Pro to clear it all. Review stays free, and nothing is deleted until you confirm.</Text>
            <Button label="Unlock Pro" onPress={() => openPaywall('post-scan')} />
            <Button variant="ghost" label="Maybe later" onPress={() => setDismissedScanAt(result.scannedAt)} />
          </View>
        )}

        {result && !scanning && (
          <Animated.View entering={FadeInDown.delay(80)} style={{ marginTop: 22, gap: 12 }}>
            <Text style={styles.section}>What we found</Text>
            <Category kind="duplicates" icon="copy" tone={colors.blue} soft={colors.blueSoft} title="Duplicates and near-identical" count={dupExtraCount(result.duplicates)} bytes={dupReclaimable(result.duplicates)} hint="Photos taken at the same moment, same size" />
            <Category kind="screenshots" icon="phone-portrait" tone={colors.violet} soft={colors.violetSoft} title="Screenshots" count={result.screenshots.length} bytes={sum(result.screenshots)} hint="Review and clear the ones you do not need" />
            <Category kind="videos" icon="videocam" tone={colors.amber} soft={colors.amberSoft} title="Large videos" count={result.largeVideos.length} bytes={sum(result.largeVideos)} hint="Videos over 100 MB, biggest first" />
            {Platform.OS === 'ios' && (
              <Category kind="live" icon={KINDS.live.icon} tone={KINDS.live.tone} soft={KINDS.live.soft} title={KINDS.live.title} count={result.livePhotos.length} bytes={sum(result.livePhotos)} hint="Photos that also store a short video clip" />
            )}
            <Category
              kind="temp"
              icon={KINDS.temp.icon}
              tone={KINDS.temp.tone}
              soft={KINDS.temp.soft}
              title={KINDS.temp.title}
              count={tempSize > 0 ? 1 : 0}
              bytes={tempSize}
              hint="Klenzer's own cache. Other apps' data stays put"
              onPress={() => {
                Alert.alert('Clear temporary files?', 'This removes Klenzer’s own cache on this device. Nothing in your photo library is deleted.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear', style: 'destructive', onPress: () => startClean([{ kind: 'temp', items: [] }]) },
                ]);
              }}
            />
            {(result.duplicates.length > 0 || tempSize > 0) && (
              <Button
                label="Quick clean: duplicates and cache"
                icon={<Ionicons name="flash" size={20} color="#fff" />}
                onPress={() => {
                  const plan = [
                    ...(result.duplicates.length ? [{ kind: 'duplicates' as const, items: result.duplicates.flatMap(dupExtras) }] : []),
                    ...(tempSize > 0 ? [{ kind: 'temp' as const, items: [] }] : []),
                  ];
                  Alert.alert('Clean these items?', 'Your phone will ask you to confirm before any photo or video is deleted.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Continue', onPress: () => startClean(plan) },
                  ]);
                }}
                style={{ marginTop: 6 }}
              />
            )}
            <Text style={styles.foot}>
              Scanned {result.photoCount.toLocaleString()} photos and {result.videoCount.toLocaleString()} videos. Photos stored only in iCloud are not measured.
            </Text>
          </Animated.View>
        )}

        {!scanning && (
          <Animated.View entering={FadeInDown.delay(120)} style={{ marginTop: 22, gap: 12 }} testID="home-tools">
            <Text style={styles.section}>Tools</Text>
            <Tool
              icon="swap-horizontal"
              tone={colors.mintDeep}
              soft={colors.mintSoft}
              title="Swipe to Organize"
              hint="Go through a month of photos: swipe left to delete, right to keep"
              onPress={() => router.push('/swipe')}
              testID="tool-swipe"
            />
            <Tool
              icon="lock-closed"
              tone={colors.violet}
              soft={colors.violetSoft}
              title="Secret Album"
              hint="Hide private photos behind Face ID or a PIN, on this iPhone only"
              onPress={() => router.push('/secret-album')}
              testID="tool-secret-album"
            />
            <Tool
              icon="people"
              tone={colors.blue}
              soft={colors.blueSoft}
              title="Merge duplicate contacts"
              hint="Find contacts with the same name, number or email"
              onPress={() => router.push('/contacts')}
              testID="tool-contacts"
            />
          </Animated.View>
        )}

        {(lifetimeFreed > 0 || lifetimeItems > 0) && (
          <View style={styles.lifetime}>
            <Ionicons name="leaf" size={18} color={colors.mintDeep} />
            <Text style={styles.lifetimeText}>
              You have freed <CountUp value={lifetimeFreed} format={(n) => formatBytes(n)} style={styles.lifetimeStrong} />
              {lifetimeItems > 0 ? ` · ${lifetimeItems.toLocaleString()} ${lifetimeItems === 1 ? 'item' : 'items'} removed` : ''}
            </Text>
          </View>
        )}
      </ScrollView>
    </PastelScreen>
  );
}

function Category(p: { onPress?: () => void; kind: string; icon: string; tone: string; soft: string; title: string; count: number; bytes: number; hint: string }) {
  const empty = p.count === 0;
  return (
    <PressableScale
      onPress={() => !empty && (p.onPress ? p.onPress() : router.push({ pathname: '/review/[kind]', params: { kind: p.kind } }))}
      accessibilityLabel={`${p.title}, ${p.count} items`}
      style={[styles.card, styles.cat]}>
      <View style={[styles.catIcon, { backgroundColor: empty ? colors.mintSoft : p.soft }]}>
        <Ionicons name={(empty ? 'checkmark' : p.icon) as never} size={24} color={empty ? colors.mintDeep : p.tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.catTitle}>{p.title}</Text>
        <Text style={styles.catHint}>{empty ? 'All clear. Nothing to clean here.' : p.hint}</Text>
      </View>
      {!empty && (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.catBytes}>{p.bytes > 0 ? formatBytes(p.bytes) : `${p.count}`}</Text>
          <Text style={styles.catCount}>{p.kind === 'temp' ? 'tap to clear' : `${p.count.toLocaleString()} items`}</Text>
        </View>
      )}
      {!empty && <Ionicons name="chevron-forward" size={18} color={colors.ink3} />}
    </PressableScale>
  );
}

function Tool(p: { icon: string; tone: string; soft: string; title: string; hint: string; onPress: () => void; testID?: string }) {
  return (
    <PressableScale onPress={p.onPress} accessibilityLabel={p.title} accessibilityHint={p.hint} style={[styles.card, styles.cat]} testID={p.testID}>
      <View style={[styles.catIcon, { backgroundColor: p.soft }]}>
        <Ionicons name={p.icon as never} size={24} color={p.tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.catTitle}>{p.title}</Text>
        <Text style={styles.catHint}>{p.hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
    </PressableScale>
  );
}

function Notice({ icon, tone, title, body, children }: { icon: string; tone: 'amber' | 'blue'; title: string; body: string; children: ReactNode }) {
  const bg = tone === 'amber' ? colors.amberSoft : colors.blueSoft;
  const fg = tone === 'amber' ? '#8A5A00' : colors.blue;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Ionicons name={icon as never} size={20} color={fg} />
        <Text style={[styles.noticeTitle, { color: fg }]}>{title}</Text>
      </View>
      <Text style={styles.noticeBody}>{body}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  brandText: { fontFamily: fonts.display, fontSize: 28, color: colors.ink, letterSpacing: -0.6 },
  gear: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 18, ...shadow },
  hero: { alignItems: 'center', gap: 4, paddingTop: 8, paddingBottom: 22 },
  hook: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink, textAlign: 'center', letterSpacing: -0.4, marginTop: 4 },
  big: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink, marginTop: 4 },
  sub: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink3, textAlign: 'center' },
  allowance: { fontFamily: fonts.semi, fontSize: 13, color: colors.blue, marginTop: 6 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF6E8', borderRadius: radius.lg, paddingVertical: 8, paddingRight: 14, paddingLeft: 4, marginTop: 14, ...shadow },
  bannerTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  bannerBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.ink2, marginTop: 2 },
  notice: { borderRadius: radius.md, padding: 16, gap: 10, marginTop: 16 },
  noticeTitle: { fontFamily: fonts.bold, fontSize: 16, flex: 1 },
  noticeBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink, marginBottom: 12, textAlign: 'center' },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.line, overflow: 'hidden', marginBottom: 10 },
  barFill: { height: '100%', borderRadius: 5, backgroundColor: colors.blue },
  note: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.ink2, textAlign: 'center' },
  section: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink, marginBottom: 2 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  catIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  catTitle: { fontFamily: fonts.semi, fontSize: 16, color: colors.ink },
  catHint: { fontFamily: fonts.body, fontSize: 13, color: colors.ink3, marginTop: 2, lineHeight: 18 },
  catBytes: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  catCount: { fontFamily: fonts.body, fontSize: 12, color: colors.ink3, marginTop: 2 },
  foot: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: colors.ink3, textAlign: 'center', marginTop: 4 },
  lifetime: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 22 },
  lifetimeText: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink2, textAlign: 'center', flexShrink: 1 },
  lifetimeStrong: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  post: { marginTop: 16, gap: 10, alignItems: 'stretch' },
  postKicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.1, color: colors.blue, textTransform: 'uppercase', textAlign: 'center' },
  postTitle: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.ink, textAlign: 'center' },
});
