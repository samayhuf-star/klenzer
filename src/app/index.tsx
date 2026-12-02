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
import { CARE_BODY, CARE_TITLE, homeDashboard, HOME_TABS, QUICK_ACTIONS } from '../lib/home-dashboard';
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
    reminders, setReminders,
  } = useStore();
  const [dismissedBubbles, setDismissedBubbles] = useState<string[]>([]);
  const [dismissedScanAt, setDismissedScanAt] = useState<number | null>(null);
  const [careOpen, setCareOpen] = useState(false);
  const chrome = homeDashboard(scanning);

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
  const sheepSize = width < 380 ? 170 : 200;
  const usedPct = disk.total ? Math.round(ratio * 100) : 0;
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

  const runClean = () => {
    if (!result) {
      Alert.alert('Scan first', 'Scanning is free. After that you choose what to clear. Nothing is deleted until you confirm.');
      return;
    }
    const plan = [
      ...(result.duplicates.length ? [{ kind: 'duplicates' as const, items: result.duplicates.flatMap(dupExtras) }] : []),
      ...(tempSize > 0 ? [{ kind: 'temp' as const, items: [] }] : []),
    ];
    if (!plan.length) {
      Alert.alert('Nothing selected', 'Open a list below and pick the items you want to remove. Nothing is deleted until you confirm.');
      return;
    }
    Alert.alert('Clean these items?', 'Your phone will ask you to confirm before any photo or video is deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: () => startClean(plan) },
    ]);
  };

  const onQuickAction = (id: (typeof QUICK_ACTIONS)[number]['id']) => {
    if (id === 'clean') runClean();
    else if (id === 'scan') {
      if (scanning) cancelScan();
      else void scan();
    } else if (id === 'care') setCareOpen((open) => !open);
    else openPaywall('settings');
  };

  const onTab = (id: (typeof HOME_TABS)[number]['id']) => {
    if (id === 'home') {
      if (scanning) cancelScan();
      return;
    }
    if (id === 'scan') onQuickAction('scan');
    else if (id === 'clean') runClean();
    else onQuickAction('shop');
  };

  return (
    <PastelScreen>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 108, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.brandText}>Klenzer</Text>
          <PressableScale onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={styles.gear}>
            <Ionicons name="settings-outline" size={22} color={colors.ink} />
          </PressableScale>
        </View>

        {chrome.showStorageCard && (
          <Animated.View entering={FadeInDown.duration(500)} testID="home-storage" style={styles.heroStage}>
            <View style={styles.halo}>
              <Sheep mood={scanning ? 'scanning' : mood} size={scanning ? Math.min(sheepSize, 156) : sheepSize} shedding={scanning} />
            </View>
            <Text style={styles.hook}>{mascotHook(mood)}</Text>
            <View style={styles.storageTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: usedPct }}>
              <View style={[styles.storageFill, { width: `${usedPct}%` }]} />
            </View>
            <Text style={styles.storageLine}>
              {formatBytes(disk.used)} used · {formatBytes(disk.free)} free{disk.total ? ` · ${usedPct}%` : ''}
            </Text>
            {!isPro && <Text style={styles.allowance}>{remainingLine(freeLeft)} · {FREE_DAILY_ACTIONS} a day</Text>}
            {isPro && <Text style={styles.allowance}>Pro · unlimited cleanups</Text>}
          </Animated.View>
        )}

        {chrome.showScanOverlay && (
          <Animated.View entering={FadeInDown} testID="scan-overlay" style={[styles.card, styles.scanCard]}>
            <Text style={styles.scanPct}>{pct}%</Text>
            <Text style={styles.cardTitle} accessibilityLiveRegion="polite">{phase}…</Text>
            <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
              <View style={[styles.barFill, { width: `${Math.max(4, pct)}%` }]} />
            </View>
            <Text style={styles.sub}>{progress?.done.toLocaleString()} of {progress?.total.toLocaleString()} items</Text>
            <Text style={styles.note}>Scanning stays free. Nothing is deleted.</Text>
            <Button variant="ghost" label="Cancel scan" onPress={cancelScan} style={{ marginTop: 4 }} />
          </Animated.View>
        )}

        {!scanning && <Button
          label={result ? 'Scan again' : 'Scan my library'}
          icon={<Ionicons name={scanning ? 'close' : 'sparkles'} size={20} color="#fff" />}
          onPress={() => void scan()}
          style={{ marginTop: 16 }}
          accessibilityLabel="Scan my photo library"
        />}

        {chrome.showQuickActions && (
          <View style={styles.actions} testID="home-actions">
            {QUICK_ACTIONS.map((action) => (
              <PressableScale
                key={action.id}
                testID={`home-action-${action.id}`}
                onPress={() => onQuickAction(action.id)}
                style={styles.action}
                accessibilityLabel={action.id === 'scan' && scanning ? 'Cancel scan' : action.label}>
                <Ionicons name={actionIcon(action.id)} size={20} color={colors.blue} />
                <Text style={styles.actionLabel}>{action.id === 'scan' && scanning ? 'Cancel' : action.label}</Text>
              </PressableScale>
            ))}
          </View>
        )}

        {careOpen && !scanning && (
          <View style={[styles.card, styles.care]}>
            <Text style={styles.careTitle}>{CARE_TITLE}</Text>
            <Text style={styles.note}>{CARE_BODY}</Text>
            <Button variant="ghost" label={reminders ? 'Reminders are on' : 'Turn on reminders'} onPress={() => void setReminders(true)} />
          </View>
        )}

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

        {showPostScan && (
          <View style={[styles.card, styles.post]} testID="post-scan">
            <Text style={styles.postKicker}>From this scan</Text>
            <Text style={styles.postTitle}>{postScanHeadline(formatBytes(reclaim))}</Text>
            <Text style={styles.note}>Unlock Pro to clear it all. Review stays free, and nothing is deleted until you confirm.</Text>
            <Button label="Unlock Pro" onPress={() => openPaywall('post-scan')} />
            <Button variant="ghost" label="Maybe later" onPress={() => setDismissedScanAt(result.scannedAt)} />
          </View>
        )}

        <View style={{ marginTop: 22, gap: 12 }}>
          <Text style={styles.section}>Tools</Text>
          <PressableScale onPress={() => router.push('/swipe')} accessibilityLabel="Swipe to organize" style={[styles.card, styles.cat]}>
            <View style={[styles.catIcon, { backgroundColor: colors.violetSoft }]}>
              <Ionicons name="albums-outline" size={24} color={colors.violet} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.catTitle}>Swipe to organize</Text>
              <Text style={styles.catHint}>Flick through photos. Nothing is deleted until you confirm.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </PressableScale>
          <PressableScale onPress={() => router.push('/secret-album')} accessibilityLabel="Secret Album" testID="tool-secret-album" style={[styles.card, styles.cat]}>
            <View style={[styles.catIcon, { backgroundColor: colors.mintSoft }]}>
              <Ionicons name="lock-closed-outline" size={24} color={colors.mintDeep} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.catTitle}>Secret Album</Text>
              <Text style={styles.catHint}>Hide private photos behind Face ID or a PIN, on this iPhone only.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </PressableScale>
          <PressableScale onPress={() => router.push('/contacts')} accessibilityLabel="Merge duplicate contacts" testID="tool-contacts" style={[styles.card, styles.cat]}>
            <View style={[styles.catIcon, { backgroundColor: colors.blueSoft }]}>
              <Ionicons name="people-outline" size={24} color={colors.blue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.catTitle}>Merge duplicate contacts</Text>
              <Text style={styles.catHint}>Find contacts with the same name, number or email.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.ink3} />
          </PressableScale>
        {result && !scanning && (
          <Animated.View entering={FadeInDown.delay(80)} style={{ gap: 12 }}>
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
        </View>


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
      {chrome.showTabs && (
        <View testID="home-tabs" style={[styles.tabs, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {HOME_TABS.map((tab) => {
            const active = tab.id === 'home' && !scanning;
            return (
              <PressableScale key={tab.id} testID={`home-tab-${tab.id}`} onPress={() => onTab(tab.id)} style={styles.tab} accessibilityLabel={tab.label}>
                <Ionicons name={tabIcon(tab.id)} size={22} color={active ? colors.blue : colors.ink3} />
                <Text style={[styles.tabLabel, active && { color: colors.blue }]}>{tab.label}</Text>
              </PressableScale>
            );
          })}
        </View>
      )}
    </PastelScreen>
  );
}

function actionIcon(id: (typeof QUICK_ACTIONS)[number]['id']) {
  if (id === 'clean') return 'sparkles-outline' as const;
  if (id === 'scan') return 'search-outline' as const;
  if (id === 'care') return 'heart-outline' as const;
  return 'bag-handle-outline' as const;
}

function tabIcon(id: (typeof HOME_TABS)[number]['id']) {
  if (id === 'home') return 'home' as const;
  if (id === 'scan') return 'search' as const;
  if (id === 'clean') return 'sparkles' as const;
  return 'bag-handle' as const;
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
  heroStage: { alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 8 },
  halo: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,251,255,0.55)',
  },
  storageTrack: { width: '100%', maxWidth: 280, height: 12, borderRadius: 8, backgroundColor: colors.line, overflow: 'hidden', marginTop: 6 },
  storageFill: { height: '100%', borderRadius: 8, backgroundColor: colors.blue },
  storageLine: { fontFamily: fonts.semi, fontSize: 14, color: colors.ink2, textAlign: 'center' },
  scanCard: { marginTop: 12, alignItems: 'center', gap: 6 },
  scanPct: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: colors.ink },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  action: { flex: 1, alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 4, ...shadow },
  actionLabel: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  care: { marginTop: 14, gap: 8 },
  careTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, textAlign: 'center' },
  tabs: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 8,
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingTop: 8,
    paddingHorizontal: 6,
    ...shadow,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
  tabLabel: { fontFamily: fonts.semi, fontSize: 11, color: colors.ink3 },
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
