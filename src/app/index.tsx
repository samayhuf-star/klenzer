import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ReactNode, useCallback, useEffect, useRef } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeBannerAd, ToolsNativeAd } from '../components/AdMobHome';
import { Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CountUp } from '../components/CountUp';
import { DailyModule } from '../components/DailyModule';
import { RadarSweep } from '../components/RadarSweep';
import { RollingNumber } from '../components/RollingNumber';
import { CategoryCard } from '../components/home/CategoryCard';
import { FloatingDock } from '../components/home/FloatingDock';
import { SmartCleanButton } from '../components/home/SmartCleanButton';
import { SummaryRow } from '../components/home/SummaryRow';
import { OnDevicePill } from '../components/Pill';
import { PressableScale } from '../components/PressableScale';
import { Ring } from '../components/Ring';
import { Screen } from '../components/Screen';
import { ThemeToggle } from '../components/ThemeToggle';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { track } from '../lib/analytics';
import { formatBytes, formatGB } from '../lib/format';
import { smartCleanGate } from '../lib/paywallTrigger';
import { adsSuppressed, hasProFeatures } from '../lib/platformAccess';
import { aiSubtitle, contactSubtitle, DockId, homeCounts, homeDashboard, liveCountLabel, photoSubtitle, sizeLabel, videoSubtitle } from '../lib/home-dashboard';
import { KINDS, kindTone } from '../lib/kinds';
import { sumFull } from '../lib/itemBytes';
import { cloudOnlyBytes, reclaimableBytes } from '../lib/reclaim';
import { dupExtraCount, dupExtras } from '../lib/scanner';
import { clutterKind } from '../lib/streak';
import { useStore } from '../lib/store';
import { usedRatio } from '../lib/storage';
import { fonts, MAX_FONT_SCALE, MIN_TARGET, radius, useElevation, useReduceMotion, useTheme } from '../theme';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const layout = useResponsiveLayout();
  const { colors, isDark } = useTheme();
  const reduce = useReduceMotion();
  const heroElevation = useElevation('raised');
  const {
    disk, access, canAskAgain, requestAccess, openSettings, manageLimited, scanning, progress, result, scan, cancelScan,
    lifetimeFreed, lifetimeItems, refreshDisk, tempSize, startClean, pending, dismissPending, isPro,
    cachedSummary, streak, newClutter, freeLeft, ready, duplicateContactsCount,
  } = useStore();
  const chrome = homeDashboard(scanning);
  const { action } = useLocalSearchParams<{ action?: string }>();

  useFocusEffect(
    useCallback(() => {
      refreshDisk();
      const t = setInterval(refreshDisk, 5000);
      return () => clearInterval(t);
    }, [refreshDisk]),
  );

  const ratio = usedRatio(disk.used, disk.total);
  const usedPct = disk.total ? Math.round(ratio * 100) : 0;
  // While a deep scan streams (result.partial), duplicate counts still come from the last scan so the number does not flash to 0.
  const live = !!result;
  const stale = !!cachedSummary && (!result || !!result.partial);
  const reclaim = live && !result.partial ? reclaimableBytes(result) : Math.max(reclaimableBytes(result), stale ? cachedSummary!.reclaimBytes : 0);
  const counts = homeCounts({
    scanned: live || !!cachedSummary,
    duplicatePhotos: live && !result.partial ? dupExtraCount(result.duplicates) : stale ? cachedSummary!.duplicatePhotos : 0,
    largeVideos: live && (!result.partial || result.largeVideos.length) ? result.largeVideos.length : stale ? cachedSummary!.largeVideos : 0,
    screenshots: live ? result.screenshots.length : (cachedSummary?.screenshots ?? 0),
    reclaimBytes: reclaim,
  });
  const denied = access === 'denied';
  const liveStats = scanning && progress ? progress.live : null;
  const pct = progress ? progress.overallPct : 0;
  const phase = progress?.phase === 'comparing' ? 'Verifying duplicates' : progress?.phase === 'measuring' ? 'Measuring file sizes' : progress?.phase === 'grouping' ? 'Analyzing categories' : 'Reading your library';
  // Until a scan has finished, sizes come from the last one, like the counts above.
  const finished = result && !result.partial ? result : null;
  const dupBytes = finished ? sumFull(finished.duplicates.flatMap(dupExtras)) : (cachedSummary?.duplicateBytes ?? 0);
  const shotBytes = finished ? sumFull(finished.screenshots) : (cachedSummary?.screenshotBytes ?? 0);
  const videoBytes = finished ? sumFull(finished.largeVideos) : (cachedSummary?.largeVideoBytes ?? 0);
  const cloudBytes = finished ? cloudOnlyBytes(finished) : (cachedSummary?.cloudBytes ?? 0);
  // At large Dynamic Type sizes the ring and rows no longer fit side by side, so they stack.
  const isStacked = fontScale > 1.3 || width < 340;
  const ringSize = isStacked ? Math.min(200, width - 120) : layout.isWide ? 200 : Math.min(156, (width - 36) * 0.44);
  const sidePad = Math.max(layout.gutter, (width - layout.contentMaxWidth) / 2 + layout.gutter);

  const enter = (delay: number) => (reduce ? undefined : FadeInDown.delay(delay).duration(420).springify().damping(18));

  const ringLabel = disk.total
    ? `Storage ${usedPct} percent used of ${formatGB(disk.total)}${counts.scanned ? `, ${formatGB(reclaim)} reclaimable` : ''}`
    : 'Storage information is not available yet';

  const buildPlan = () => {
    if (!result) return [];
    return [
      ...(result.duplicates.length ? [{ kind: 'duplicates' as const, items: result.duplicates.flatMap(dupExtras) }] : []),
      ...(tempSize > 0 ? [{ kind: 'temp' as const, items: [] }] : []),
    ];
  };

  /** Smart Cleaning: scan first, then one confirmed clean of duplicates and Klenzer's own cache. */
  const smartClean = () => {
    if (scanning) return;
    if (!result) {
      void scan();
      return;
    }
    const plan = buildPlan();
    if (!plan.length) {
      Alert.alert('Nothing to clean right now', 'Open a category below to review items yourself. Nothing is deleted until you confirm.');
      return;
    }
    const planItems = plan.reduce((n, p) => n + (p.kind === 'temp' ? 1 : p.items.length), 0);
    const gate = smartCleanGate({ isPro: hasProFeatures(isPro, Platform.OS), planItems, remaining: freeLeft });
    if (gate.action === 'paywall') {
      // Free quota is spent: go straight to the paywall at the moment of intent instead of a dead-end confirm.
      void track.quotaHit('smart-clean', gate.blocked);
      router.push({ pathname: '/paywall', params: { placement: gate.placement } });
      return;
    }
    const planBytes = sumFull(plan.flatMap((p) => p.items)) + (plan.some((p) => p.kind === 'temp') ? tempSize : 0);
    Alert.alert('Clean these items?', `${[counts.duplicatePhotos ? `${counts.duplicatePhotos.toLocaleString('en-US')} duplicate photos` : '', tempSize > 0 ? 'temporary files' : ''].filter(Boolean).join(' and ')}, ${formatBytes(planBytes)}. Your phone will ask you to confirm before any photo or video is deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: () => startClean(plan) },
    ]);
  };

  // Widget "Clean Now" deep link (klenzer://smart-clean): run Smart Clean once, then clear the param.
  const smartCleanRef = useRef(smartClean);
  useEffect(() => {
    smartCleanRef.current = smartClean;
  });
  useEffect(() => {
    if (action !== 'smart-clean' || !ready || (access !== 'granted' && access !== 'limited')) return;
    router.setParams({ action: undefined });
    smartCleanRef.current();
  }, [action, ready, access]);

  const openReview = (kind: string) => {
    if (scanning) {
      if (result && ((kind === 'screenshots' && result.screenshots.length > 0) || (kind === 'videos' && result.largeVideos.length > 0))) {
        router.push({ pathname: '/review/[kind]', params: { kind } });
        return;
      }
      Alert.alert('Scan in progress', 'Your library is still scanning. Results will be ready as soon as it finishes.');
      return;
    }
    if (!result || result.partial) {
      void scan();
      return;
    }
    router.push({ pathname: '/review/[kind]', params: { kind } });
  };

  /** The Photo card counts duplicates and screenshots together, so let the person pick which list to open. */
  const openPhotoCleanup = () => {
    if (scanning || !finished || !counts.screenshots) return openReview('duplicates');
    if (!counts.duplicatePhotos) return openReview('screenshots');
    const line = (n: number, label: string, bytes: number) => `${label}: ${n.toLocaleString('en-US')}${bytes > 0 ? ` · ${formatBytes(bytes)}` : ''}`;
    Alert.alert('Photo Cleanup', 'What do you want to review?', [
      { text: line(counts.duplicatePhotos, 'Duplicates', dupBytes), onPress: () => openReview('duplicates') },
      { text: line(counts.screenshots, 'Screenshots', shotBytes), onPress: () => openReview('screenshots') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const onDock = (id: DockId) => {
    if (id === 'swipe') router.push('/swipe');
    else if (id === 'vault') router.push('/vault');
  };

  const dup = kindTone('duplicates', colors);
  const vid = kindTone('videos', colors);
  const shot = kindTone('screenshots', colors);

  return (
    <Screen aurora={false}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}>
        {/* ---------- Split hero ---------- */}
        <View style={styles.heroWrap}>
        <View
          testID="home-storage"
          style={[styles.hero, { backgroundColor: colors.hero, borderColor: colors.heroBorder, paddingTop: insets.top + 8, paddingHorizontal: sidePad }, heroElevation]}>
          <LinearGradient
            pointerEvents="none"
            colors={[`${colors.ring[0]}${isDark ? '2E' : '1A'}`, `${colors.ring[2]}00`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, styles.heroWash]}
          />
          <View style={styles.header}>
            <View style={styles.headerSide}>
              <PressableScale onPress={() => router.push('/settings')} accessibilityLabel="Settings" accessibilityHint="Opens settings" style={[styles.iconBtn, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
                <Ionicons name="settings-outline" size={20} color={colors.text} />
              </PressableScale>
              <ThemeToggle />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE.hero}>
              AI Klenzer
            </Text>
            <View style={[styles.headerSide, { justifyContent: 'flex-end' }]}>
              <OnDevicePill />
            </View>
          </View>

          <View style={[styles.split, isStacked && { flexDirection: 'column', alignItems: 'stretch' }]}>
            <View style={[styles.left, isStacked && { alignSelf: 'center' }]} accessible accessibilityRole="image" accessibilityLabel={ringLabel}>
              <Ring size={ringSize} stroke={Math.max(9, Math.round(ringSize / 13))} progress={ratio}>
                <Text style={[styles.pct, { color: colors.text, fontSize: ringSize * 0.25 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.hero}>
                  {disk.total ? `${usedPct}%` : '--'}
                </Text>
                <Text style={[styles.ofGb, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
                  {disk.total ? `of ${formatGB(disk.total)}` : 'used'}
                </Text>
              </Ring>
              <Text style={[styles.used, { color: colors.text }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
                Used {formatGB(disk.used)}
              </Text>
              <View style={styles.reclaimRow}>
                <Ionicons name="sparkles" size={13} color={colors.accent} />
                <Text style={[styles.reclaim, { color: colors.accent }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
                  {counts.scanned ? `${formatGB(reclaim)} Reclaimable` : 'Scan to find space'}
                </Text>
              </View>
              {!scanning && cloudBytes > 0 && (
                <Text style={[styles.cloud, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.chrome}>
                  + {formatBytes(cloudBytes)} in iCloud
                </Text>
              )}
            </View>

            <View style={styles.right}>
              <SummaryRow
                testID="summary-duplicates"
                index={0}
                icon="copy"
                tone={dup.tone}
                soft={dup.soft}
                label="Duplicate Photos"
                count={liveCountLabel(liveStats ? liveStats.duplicates : counts.duplicatePhotos, liveStats?.duplicatesPct ?? 0, scanning, counts.scanned)}
                size={sizeLabel(dupBytes, scanning)}
                spoken={scanning && liveStats ? `${liveStats.duplicates} found, ${liveStats.duplicatesPct} percent` : counts.scanned ? `${counts.duplicatePhotos} items` : 'not scanned yet'}
                onPress={() => openReview('duplicates')}
              />
              <SummaryRow
                testID="summary-videos"
                index={1}
                icon="videocam"
                tone={vid.tone}
                soft={vid.soft}
                label="Large Videos"
                count={liveCountLabel(liveStats ? liveStats.largeVideos : counts.largeVideos, liveStats?.videosPct ?? 0, scanning, counts.scanned)}
                size={sizeLabel(videoBytes, scanning)}
                spoken={scanning && liveStats ? `${liveStats.largeVideos} found, ${liveStats.videosPct} percent` : counts.scanned ? `${counts.largeVideos} items` : 'not scanned yet'}
                onPress={() => openReview('videos')}
              />
              <SummaryRow
                testID="summary-contacts"
                index={2}
                icon="people"
                tone={shot.tone}
                soft={shot.soft}
                label="Duplicate Contacts"
                count={
                  liveStats && liveStats.contactsPct > 0 && liveStats.contactsPct < 100
                    ? `${liveStats.duplicateContacts.toLocaleString('en-US')} · ${liveStats.contactsPct}%`
                    : duplicateContactsCount !== null
                      ? duplicateContactsCount.toLocaleString('en-US')
                      : 'Scan'
                }
                spoken={duplicateContactsCount !== null ? `${duplicateContactsCount} duplicate contacts` : 'tap to scan contacts'}
                onPress={() => router.push('/contacts')}
              />
            </View>
          </View>

        </View>
        {/* Primary action anchored cleanly in normal flow below the hero (never overlaps scrolled content) */}
        <View style={styles.pillSlot} pointerEvents="box-none">
          <SmartCleanButton
            onPress={smartClean}
            disabled={scanning}
            label={scanning ? 'Scanning…' : 'Smart Cleaning'}
            hint={result ? 'Cleans duplicates after you confirm' : 'Scans your library first'}
          />
        </View>
        </View>

        <View style={[styles.body, { paddingHorizontal: sidePad }]}>
          {chrome.showScanOverlay && (
            <View testID="scan-overlay">
              <Card style={{ alignItems: 'center', gap: 8 }}>
                <RadarSweep size={layout.isWide ? 168 : 138} progress={pct / 100}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }} accessibilityLiveRegion="polite">
                    <RollingNumber text={String(pct)} style={[styles.scanPct, { color: colors.text }]} lineHeight={46} maxFontSizeMultiplier={MAX_FONT_SCALE.hero} />
                    <Text style={[styles.scanUnit, { color: colors.text2 }]} maxFontSizeMultiplier={MAX_FONT_SCALE.hero}>%</Text>
                  </View>
                </RadarSweep>
                <Text style={[styles.cardTitle, { color: colors.text }]} accessibilityLiveRegion="polite" accessibilityLabel={`${phase}, ${pct} percent`}>
                  {phase}…
                </Text>
                <View
                  style={[styles.bar, { backgroundColor: colors.track }]}
                  accessibilityRole="progressbar"
                  accessibilityLabel="Scan progress"
                  accessibilityValue={{ min: 0, max: 100, now: pct }}>
                  <LinearGradient colors={colors.ring} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.barFill, { width: `${Math.max(4, pct)}%` }]} />
                </View>
                <Text style={[styles.note, { color: colors.text2 }]}>
                  {(progress?.done ?? 0).toLocaleString()} of {(progress?.total ?? 0).toLocaleString()} items. Scanning continues smoothly if you switch tabs.
                </Text>
                {liveStats && (
                  <View style={styles.liveGrid}>
                    <View style={[styles.liveChip, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
                      <Text style={[styles.liveLabel, { color: colors.text2 }]}>Photos</Text>
                      <Text style={[styles.liveVal, { color: colors.text }]}>{liveStats.photos.toLocaleString()} · {liveStats.photosPct}%</Text>
                    </View>
                    <View style={[styles.liveChip, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
                      <Text style={[styles.liveLabel, { color: colors.text2 }]}>Videos</Text>
                      <Text style={[styles.liveVal, { color: colors.text }]}>{liveStats.videos.toLocaleString()} · {liveStats.videosPct}%</Text>
                    </View>
                    <View style={[styles.liveChip, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
                      <Text style={[styles.liveLabel, { color: colors.text2 }]}>Duplicates</Text>
                      <Text style={[styles.liveVal, { color: colors.text }]}>{liveStats.duplicates.toLocaleString()} · {liveStats.duplicatesPct}%</Text>
                    </View>
                    <View style={[styles.liveChip, { backgroundColor: colors.row, borderColor: colors.cardBorder }]}>
                      <Text style={[styles.liveLabel, { color: colors.text2 }]}>Screenshots</Text>
                      <Text style={[styles.liveVal, { color: colors.text }]}>{liveStats.screenshots.toLocaleString()} · {liveStats.screenshotsPct}%</Text>
                    </View>
                  </View>
                )}
                <Button variant="ghost" label="Cancel scan" onPress={cancelScan} />
              </Card>
            </View>
          )}

          {denied && (
            <Notice icon="lock-closed" tone="warning" title="Photo access is off" body="Klenzer needs to read your photo library to find clutter. Photos never leave your device.">
              <Button variant="light" label={canAskAgain ? 'Allow access' : 'Open Settings'} onPress={canAskAgain ? requestAccess : openSettings} />
            </Notice>
          )}
          {access === 'limited' && (
            <Notice icon="images" tone="info" title="Limited photo access" body="Klenzer can only see the photos you selected, so results may be incomplete.">
              <Button variant="light" label="Choose more photos" onPress={manageLimited} />
            </Notice>
          )}
          {pending && Platform.OS === 'ios' && (
            <Notice
              icon="trash-bin"
              tone="warning"
              title={`${formatBytes(pending.bytes)} still in Recently Deleted`}
              body="iPhone only frees this space once Recently Deleted is emptied, and apps cannot do that for you. Tap below and we will show you exactly where it is.">
              <Button variant="light" label="Show me where" onPress={() => router.push('/recently-deleted')} />
              <Button variant="ghost" label="I emptied it" onPress={dismissPending} />
            </Notice>
          )}

          <DailyModule streak={streak} clutter={newClutter} scanned={counts.scanned} onReview={() => openReview(clutterKind(newClutter))} />

          {/* ---------- 2x2 category cards (one row of four on wide windows) ---------- */}
          {chrome.showCategories && (
            <View style={[styles.grid, layout.isExtraWide && { flexDirection: 'row' }]} testID="home-categories">
              <Animated.View entering={enter(80)} style={[styles.gridRow, layout.isExtraWide && { flex: 1 }]}>
                <CategoryCard
                  testID="card-photos"
                  icon="images"
                  tone={dup.tone}
                  soft={dup.soft}
                  title="Photo Cleanup"
                  size={sizeLabel(dupBytes + shotBytes, scanning)}
                  subtitle={photoSubtitle(counts, liveStats)}
                  badge={liveStats ? `${liveStats.photosPct}%` : undefined}
                  hint="Review duplicate photos and screenshots"
                  onPress={openPhotoCleanup}
                />
                <CategoryCard
                  testID="card-videos"
                  icon="videocam"
                  tone={vid.tone}
                  soft={vid.soft}
                  title="Video Cleanup"
                  size={sizeLabel(videoBytes, scanning)}
                  subtitle={videoSubtitle(counts, liveStats)}
                  badge={liveStats ? `${liveStats.videosPct}%` : undefined}
                  hint="Review large videos, biggest first"
                  onPress={() => openReview('videos')}
                />
              </Animated.View>
              <Animated.View entering={enter(160)} style={[styles.gridRow, layout.isExtraWide && { flex: 1 }]}>
                <CategoryCard
                  testID="card-contacts"
                  icon="person"
                  tone={colors.success}
                  soft={colors.successSoft}
                  title="Contact Cleanup"
                  subtitle={contactSubtitle(duplicateContactsCount, liveStats)}
                  badge={liveStats && liveStats.contactsPct > 0 && liveStats.contactsPct < 100 ? `${liveStats.contactsPct}%` : undefined}
                  hint="Opens contact cleanup"
                  onPress={() => router.push('/contacts')}
                />
                <CategoryCard
                  testID="card-ai"
                  icon="color-wand"
                  tone={colors.violet}
                  soft={colors.violetSoft}
                  title="AI Cleanup"
                  size={sizeLabel(shotBytes, scanning)}
                  subtitle={aiSubtitle(counts, liveStats)}
                  badge={liveStats ? `${liveStats.screenshotsPct}%` : '+ AI'}
                  hint={counts.screenshots > 0 ? 'Review screenshots' : 'Runs Smart Cleaning on this device'}
                  onPress={() => (counts.screenshots > 0 ? openReview('screenshots') : smartClean())}
                />
              </Animated.View>
            </View>
          )}

          {result && !scanning && (
            <Animated.View entering={enter(200)} testID="scan-results" style={{ gap: 10 }}>
              <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>More to clean</Text>
              <MoreRow kind="screenshots" count={result.screenshots.length} bytes={shotBytes} />
              <ToolsNativeAd isSubscriber={adsSuppressed(isPro, Platform.OS)} />
              {Platform.OS === 'ios' && <MoreRow kind="live" count={result.livePhotos.length} bytes={sumFull(result.livePhotos)} />}
              <MoreRow
                kind="temp"
                count={tempSize > 0 ? 1 : 0}
                bytes={tempSize}
                actionLabel="Tap to clear"
                onPress={() =>
                  Alert.alert('Clear temporary files?', 'This removes Klenzer’s own cache on this device. Nothing in your photo library is deleted.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Clear', style: 'destructive', onPress: () => startClean([{ kind: 'temp', items: [] }]) },
                  ])
                }
              />
              <Text style={[styles.foot, { color: colors.text3 }]}>
                Scanned {result.photoCount.toLocaleString()} photos and {result.videoCount.toLocaleString()} videos. {cloudBytes > 0 ? `Sizes include ${formatBytes(cloudBytes)} stored only in iCloud. Deleting those frees iCloud space, not space on this phone.` : ''}
              </Text>
            </Animated.View>
          )}

          {(lifetimeFreed > 0 || lifetimeItems > 0) && (
            <View style={styles.lifetime} accessible accessibilityLabel={`You have freed ${formatBytes(lifetimeFreed)}`}>
              <Ionicons name="leaf" size={18} color={colors.success} />
              <Text style={[styles.lifetimeText, { color: colors.text2 }]}>
                You have freed <CountUp value={lifetimeFreed} format={(n) => formatBytes(n)} style={[styles.lifetimeStrong, { color: colors.text }]} />
                {lifetimeItems > 0 ? ` · ${lifetimeItems.toLocaleString()} ${lifetimeItems === 1 ? 'item' : 'items'} removed` : ''}
              </Text>
            </View>
          )}
          <HomeBannerAd isSubscriber={adsSuppressed(isPro, Platform.OS)} />
        </View>
      </ScrollView>
      {chrome.showDock && <FloatingDock active="clean" onSelect={onDock} />}
    </Screen>
  );
}

function MoreRow({ kind, count, bytes, onPress, actionLabel }: { kind: 'screenshots' | 'live' | 'temp'; count: number; bytes: number; onPress?: () => void; actionLabel?: string }) {
  const { colors } = useTheme();
  const elevation = useElevation('card');
  const { tone, soft } = kindTone(kind, colors);
  const empty = count === 0;
  const k = KINDS[kind];
  const sub = empty ? 'All clear' : kind === 'temp' ? actionLabel : `${count.toLocaleString()} items`;
  return (
    <PressableScale
      onPress={() => !empty && (onPress ? onPress() : router.push({ pathname: '/review/[kind]', params: { kind } }))}
      accessibilityLabel={`${k.title}, ${empty ? 'all clear' : `${count} items, ${formatBytes(bytes)}`}`}
      accessibilityHint={empty ? undefined : 'Opens the review list'}
      style={[styles.more, { backgroundColor: colors.card }, elevation]}>
      <View style={[styles.moreIcon, { backgroundColor: empty ? colors.successSoft : soft }]}>
        <Ionicons name={(empty ? 'checkmark' : k.icon) as never} size={20} color={empty ? colors.success : tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.moreTitle, { color: colors.text }]}>{k.title}</Text>
        <Text style={[styles.moreSub, { color: colors.text2 }]}>{sub}</Text>
      </View>
      {!empty && <Text style={[styles.moreBytes, { color: colors.text }]}>{bytes > 0 ? formatBytes(bytes) : ''}</Text>}
      {!empty && <Ionicons name="chevron-forward" size={16} color={colors.text3} />}
    </PressableScale>
  );
}

function Notice({ icon, tone, title, body, children }: { icon: string; tone: 'warning' | 'info'; title: string; body: string; children: ReactNode }) {
  const { colors } = useTheme();
  const bg = tone === 'warning' ? colors.warningSoft : colors.infoSoft;
  const fg = tone === 'warning' ? colors.warning : colors.info;
  return (
    <View style={[styles.notice, { backgroundColor: bg, borderColor: colors.cardBorder }]} accessible={false}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Ionicons name={icon as never} size={20} color={fg} />
        <Text accessibilityRole="header" style={[styles.noticeTitle, { color: fg }]}>{title}</Text>
      </View>
      <Text style={[styles.noticeBody, { color: colors.text2 }]}>{body}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  heroWrap: { position: 'relative', zIndex: 2 },
  hero: { borderBottomLeftRadius: 46, borderBottomRightRadius: 46, borderWidth: 1, borderTopWidth: 0, paddingHorizontal: 18, paddingBottom: 46, overflow: 'hidden' },
  heroWash: { borderBottomLeftRadius: 46, borderBottomRightRadius: 46 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 14 },
  headerSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: { width: MIN_TARGET, height: MIN_TARGET, borderRadius: MIN_TARGET / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 21, letterSpacing: -0.4, textAlign: 'center' },
  split: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  left: { alignItems: 'center', gap: 4 },
  right: { flex: 1, gap: 8 },
  pct: { fontFamily: fonts.bold, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  ofGb: { fontFamily: fonts.medium, fontSize: 12 },
  used: { fontFamily: fonts.bold, fontSize: 14, marginTop: 8, fontVariant: ['tabular-nums'] },
  cloud: { fontFamily: fonts.medium, fontSize: 11.5, fontVariant: ['tabular-nums'] },
  reclaimRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reclaim: { fontFamily: fonts.semi, fontSize: 12.5, fontVariant: ['tabular-nums'] },
  pillSlot: { marginTop: -27, alignItems: 'center', zIndex: 3 },
  body: { position: 'relative', zIndex: 1, paddingHorizontal: 18, paddingTop: 18, gap: 14 },
  grid: { gap: 12 },
  gridRow: { flexDirection: 'row', gap: 12 },
  scanPct: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 46, fontVariant: ['tabular-nums'] },
  scanUnit: { fontFamily: fonts.bold, fontSize: 18, marginLeft: 2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 17, textAlign: 'center' },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', alignSelf: 'stretch' },
  barFill: { height: '100%', borderRadius: 5 },
  note: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  liveGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'stretch', marginTop: 4 },
  liveChip: { width: '48%', flexGrow: 1, borderRadius: radius.md - 4, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 10, gap: 2 },
  liveLabel: { fontFamily: fonts.medium, fontSize: 11.5 },
  liveVal: { fontFamily: fonts.bold, fontSize: 13.5, fontVariant: ['tabular-nums'] },
  section: { fontFamily: fonts.bold, fontSize: 19, marginTop: 4 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, borderWidth: 1, padding: 12, minHeight: 64 },
  moreIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  moreTitle: { fontFamily: fonts.semi, fontSize: 15.5 },
  moreSub: { fontFamily: fonts.body, fontSize: 12.5, marginTop: 1 },
  moreBytes: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  foot: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 4 },
  notice: { borderRadius: radius.md, borderWidth: 1, padding: 16, gap: 10 },
  noticeTitle: { fontFamily: fonts.bold, fontSize: 16, flex: 1 },
  noticeBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  lifetime: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 },
  lifetimeText: { fontFamily: fonts.semi, fontSize: 14, textAlign: 'center', flexShrink: 1 },
  lifetimeStrong: { fontFamily: fonts.bold, fontSize: 14 },
});
