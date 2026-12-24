import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import * as MediaLibrary from 'expo-media-library/legacy';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import {
  Allowance,
  consumeAllowance,
  crossLimitMessage,
  decideGate,
  normalizeAllowance,
  parseAllowance,
  remainingFree,
  shouldOpenDailyLimit,
  takeAcrossGroups,
} from './gating';
import { DiskInfo, getDiskInfo, getDiskInfoSync } from './disk';
import { Kind } from './kinds';
import { initAds, preloadInterstitial } from './ads';
import { logAnalyticsEvent, track } from './analytics';
import { cue } from './feedback';
import { recordNonFatal } from './crashlytics';
import { loadSummary, saveSummary, saveSummaryDirect, ScanSummary, summarize as summarizeNow } from './scanCache';
import { doneToday, emptyStreak, loadStreak, NewClutter, recordCleanupDay, saveStreak, StreakState, todaysNewClutter, visibleStreak } from './streak';
import { daysSinceInstall } from './winback';
import { retentionTags } from './reminderPlan';
import { setRetentionTags } from './push';
import { usedRatio } from './storage';
import { isScreenshotDemo, markScreenshotDemoUi, SCREENSHOT_DEMO_TEMP_BYTES, screenshotDemoDisk, screenshotDemoScanResult } from './screenshot-demo';
import { initIAP, onEntitlementChange, refreshEntitlements } from './purchases';
import { hasProFeatures, purchaseUiEnabled } from './platformAccess';
import { rewardedConvertActive } from './rewardedUnlock';
import { endScanActivity, startScanActivity, syncWidgetSnapshot, updateScanActivity } from './liveActivity';
import { reclaimableBytes } from './reclaim';
import { idleScanUi, isScanLocked, reduceScanUi, releaseScanLock, ScanUi, shouldKeepScanResult, tryAcquireScanLock } from './scan-session';
import { deleteItems, Item, Progress, ScanResult, scanLibrary } from './scanner';
import { clearTemp, tempBytes } from './temp';
import { disableReminders, enableReminders, permissionState, remindersPref, scheduleReminders, showPhotosHint } from './reminders';
import { duplicateContactsExtraCount, getContactsPermissionStatus, scanDuplicateContacts } from './contacts';

type Access = 'unknown' | 'granted' | 'limited' | 'denied';

export type CleanRow = {
  kind: Kind;
  count: number;
  bytes: number;
  done: number;
  status: 'pending' | 'active' | 'done' | 'cancelled';
  note?: string;
};
export type Cleaning = { rows: CleanRow[]; phase: 'working' | 'finished' | 'cancelled' | 'error'; freed: number; mode?: 'delete' | 'convert' };
export type CleanPlan = { kind: Kind; items: Item[] }[];
type Pending = { bytes: number; baselineFree: number };
export type LastFreed = { bytes: number; count: number; action?: 'delete' | 'convert' };

type Ctx = {
  ready: boolean;
  onboarded: boolean;
  finishOnboarding: () => void;
  paywallPending: boolean;
  clearPaywallPending: () => void;
  access: Access;
  canAskAgain: boolean;
  requestAccess: () => Promise<Access>;
  openSettings: () => void;
  manageLimited: () => Promise<void>;
  disk: DiskInfo;
  refreshDisk: () => void;
  scanning: boolean;
  progress: Progress | null;
  result: ScanResult | null;
  scan: () => Promise<void>;
  cancelScan: () => void;
  cleaning: Cleaning | null;
  /** Every delete goes through the daily allowance. Scanning never calls this. */
  startClean: (plan: CleanPlan) => void;
  /** Live Photo convert is Pro only. */
  startConvert: (items: Item[], videoBytes?: number) => void;
  /** Continues a clean or convert that was waiting on a purchase. */
  completeUnlock: () => void;
  isPro: boolean;
  freeLeft: number;
  tempSize: number;
  pending: Pending | null;
  dismissPending: () => void;
  openPhotos: () => void;
  reminders: boolean;
  setReminders: (on: boolean) => Promise<'on' | 'off' | 'blocked'>;
  lifetimeFreed: number;
  lifetimeItems: number;
  lastFreed: LastFreed | null;
  /** Headline numbers from the previous scan: painted instantly while the fresh scan streams in. */
  cachedSummary: ScanSummary | null;
  streak: { current: number; best: number; doneToday: boolean };
  newClutter: NewClutter;
  duplicateContactsCount: number | null;
  setDuplicateContactsCount: (count: number | null) => void;
};

const KEYS = {
  onboarded: 'klenzer.onboarded.v1',
  freed: 'klenzer.freed.v1',
  items: 'klenzer.items.v1',
  pending: 'klenzer.pending.v1',
  allowance: 'klenzer.allowance.v1',
  paywallPending: 'klenzer.paywall.pending.v1',
  convertPending: 'klenzer.convert.pending.v1',
};

const RECENTLY_DELETED_URL = 'photos-navigation://album?name=recently-deleted';
const StoreCtx = createContext<Ctx>(null as never);
export const useStore = () => useContext(StoreCtx);

const toAccess = (p: MediaLibrary.PermissionResponse): Access =>
  p.status === 'granted' ? (p.accessPrivileges === 'limited' ? 'limited' : 'granted') : p.status === 'denied' ? 'denied' : 'unknown';

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [paywallPending, setPaywallPending] = useState(false);
  const [access, setAccess] = useState<Access>('unknown');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [disk, setDisk] = useState<DiskInfo>(() => getDiskInfoSync());
  const [scanUi, setScanUi] = useState<ScanUi>(idleScanUi);
  const scanUiRef = useRef<ScanUi>(idleScanUi());
  const [result, setResult] = useState<ScanResult | null>(null);
  const resultRef = useRef<ScanResult | null>(null);
  const scanInFlightRef = useRef(false);
  const hasAutoScannedRef = useRef(false);
  const [duplicateContactsCount, setDuplicateContactsCountState] = useState<number | null>(null);
  const duplicateContactsRef = useRef<number | null>(null);
  const contactsLiveRef = useRef({ count: 0, pct: 0 });
  const [lifetimeFreed, setLifetimeFreed] = useState(0);
  const [lifetimeItems, setLifetimeItems] = useState(0);
  const [lastFreed, setLastFreed] = useState<LastFreed | null>(null);
  const [cleaning, setCleaning] = useState<Cleaning | null>(null);
  const [tempSize, setTempSize] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [reminders, setRemindersState] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const [dayTick, setDayTick] = useState(0);
  const [cachedSummary, setCachedSummary] = useState<ScanSummary | null>(null);
  const setDuplicateContactsCount = useCallback((count: number | null) => {
    duplicateContactsRef.current = count;
    setDuplicateContactsCountState(count);
    setCachedSummary((prev) => {
      if (!prev) return prev;
      const next = { ...prev, duplicateContacts: count };
      void saveSummaryDirect(next);
      return next;
    });
  }, []);
  const [streakState, setStreakState] = useState<StreakState>(emptyStreak);
  const streakRef = useRef<StreakState>(emptyStreak());
  const signal = useRef({ cancelled: false });
  const allowanceRef = useRef<Allowance | null>(null);
  const isProRef = useRef(false);
  // Feature gates use hasProFeatures (always true where the app is free with ads).
  const proFeaturesRef = useRef(hasProFeatures(false, Platform.OS));
  const afterUnlock = useRef<CleanPlan | null>(null);
  const afterUnlockConvert = useRef<{ items: Item[]; videoBytes: number } | null>(null);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  useEffect(() => {
    isProRef.current = isPro;
    proFeaturesRef.current = hasProFeatures(isPro, Platform.OS);
  }, [isPro]);

  useEffect(() => {
    (async () => {
      try {
        const [o, f, it, pd, allow, wall] = await Promise.all([
          AsyncStorage.getItem(KEYS.onboarded),
          AsyncStorage.getItem(KEYS.freed),
          AsyncStorage.getItem(KEYS.items),
          AsyncStorage.getItem(KEYS.pending),
          AsyncStorage.getItem(KEYS.allowance),
          AsyncStorage.getItem(KEYS.paywallPending),
        ]);
        setOnboarded(o === '1');
        setLifetimeFreed(Number(f) || 0);
        setLifetimeItems(Number(it) || 0);
        if (pd) setPending(JSON.parse(pd));
        const normalized = normalizeAllowance(parseAllowance(allow), new Date());
        allowanceRef.current = normalized;
        setAllowance(normalized);
        setPaywallPending(wall === '1');
        if (isScreenshotDemo()) {
          markScreenshotDemoUi();
          setAccess('granted');
          setCanAskAgain(true);
          setDisk(screenshotDemoDisk());
          setResult(screenshotDemoScanResult());
          setTempSize(SCREENSHOT_DEMO_TEMP_BYTES);
          setLifetimeFreed(2_400_000_000);
          setLifetimeItems(428);
          setReady(true);
          return;
        }
      } catch {}
      try {
        const [sum, st] = await Promise.all([loadSummary(), loadStreak()]);
        setCachedSummary(sum);
        if (sum && typeof sum.duplicateContacts === 'number') {
          duplicateContactsRef.current = sum.duplicateContacts;
          setDuplicateContactsCountState(sum.duplicateContacts);
        }
        streakRef.current = st;
        setStreakState(st);
      } catch {}
      try {
        setRemindersState((await remindersPref()) && (await permissionState()) === 'granted');
      } catch {}
      try {
        const p = await MediaLibrary.getPermissionsAsync(false, ['photo', 'video']);
        setAccess(toAccess(p));
        setCanAskAgain(p.canAskAgain);
      } catch {}
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    let stop = () => {};
    let alive = true;
    (async () => {
      try {
        // Without purchase UI: skip the store connection entirely and start ads right away.
        if (!purchaseUiEnabled(Platform.OS)) {
          void initAds(false);
          void preloadInterstitial(false);
          return;
        }
        await initIAP();
        const pro = await refreshEntitlements();
        if (alive) {
          setIsPro(pro);
          if (pro) {
            setPaywallPending(false);
            AsyncStorage.removeItem(KEYS.paywallPending).catch(() => {});
          } else {
            await initAds(false);
            void preloadInterstitial(false);
          }
        }
      } catch {}
      if (!alive) return;
      stop = onEntitlementChange((pro) => {
        if (!alive) return;
        setIsPro(pro);
        if (pro) {
          setPaywallPending(false);
          AsyncStorage.removeItem(KEYS.paywallPending).catch(() => {});
        } else {
          void initAds(false);
          void preloadInterstitial(false);
        }
      });
    })();
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const finishOnboarding = useCallback(() => {
    setOnboarded(true);
    const showPostOnboardingPaywall = purchaseUiEnabled(Platform.OS);
    setPaywallPending(showPostOnboardingPaywall);
    void logAnalyticsEvent('onboarding_complete');
    AsyncStorage.multiSet([
      [KEYS.onboarded, '1'],
      [KEYS.paywallPending, showPostOnboardingPaywall ? '1' : '0'],
    ]).catch(() => {});
  }, []);

  const clearPaywallPending = useCallback(() => {
    setPaywallPending(false);
    AsyncStorage.removeItem(KEYS.paywallPending).catch(() => {});
  }, []);

  const requestAccess = useCallback(async () => {
    if (isScreenshotDemo()) {
      setAccess('granted');
      return 'granted';
    }
    const p = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
    const a = toAccess(p);
    setAccess(a);
    setCanAskAgain(p.canAskAgain);
    return a;
  }, []);

  const diskSeq = useRef(0);
  const refreshDisk = useCallback(() => {
    const seq = ++diskSeq.current;
    getDiskInfo().then((d) => seq === diskSeq.current && setDisk(d)).catch(() => {});
    setTempSize(tempBytes());
  }, []);

  const addFreed = useCallback((bytes: number) => {
    if (bytes <= 0) return;
    setLifetimeFreed((n) => {
      const next = n + bytes;
      AsyncStorage.setItem(KEYS.freed, String(next)).catch(() => {});
      return next;
    });
  }, []);

  const addItems = useCallback((count: number) => {
    if (count <= 0) return;
    setLifetimeItems((n) => {
      const next = n + count;
      AsyncStorage.setItem(KEYS.items, String(next)).catch(() => {});
      return next;
    });
  }, []);

  const pendingRef = useRef<Pending | null>(null);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  const settlePending = useCallback(() => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    addFreed(p.bytes);
    setPending(null);
    AsyncStorage.removeItem(KEYS.pending).catch(() => {});
  }, [addFreed]);

  useEffect(() => {
    const kick = () => {
      refreshDisk();
      // Picks up a renewal, refund, expiry or approved payment that happened while the app was away.
      void refreshEntitlements().then(setIsPro);
      setDayTick((n) => n + 1);
    };
    const t = setTimeout(kick, 0);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') kick();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [refreshDisk]);

  const pollDisk = useCallback(() => {
    let n = 0;
    const t = setInterval(() => {
      refreshDisk();
      if (++n >= 20) clearInterval(t);
    }, 1500);
  }, [refreshDisk]);

  useEffect(() => {
    if (pending && disk.free - pending.baselineFree >= pending.bytes * 0.5) settlePending();
  }, [disk.free, pending, settlePending]);

  const newClutter = useMemo(() => {
    void dayTick;
    return todaysNewClutter(result, new Date());
  }, [result, dayTick]);
  const usedPct = disk.total ? Math.round(usedRatio(disk.used, disk.total) * 100) : 0;
  const streakShown = useMemo(() => {
    void dayTick;
    const now = new Date();
    return { current: visibleStreak(streakState, now), best: streakState.best, doneToday: doneToday(streakState, now) };
  }, [streakState, dayTick]);

  const streakCount = streakShown.current;
  const reminderCtx = useMemo(
    () => ({ pendingBytes: pending?.bytes, usedRatio: usedPct / 100, newClutterCount: newClutter.total, streak: streakCount }),
    [pending?.bytes, usedPct, newClutter.total, streakCount],
  );

  useEffect(() => {
    if (!ready) return;
    void scheduleReminders(reminderCtx);
    void setRetentionTags(
      retentionTags({
        streak: reminderCtx.streak,
        usedRatio: reminderCtx.usedRatio,
        pendingBytes: reminderCtx.pendingBytes ?? 0,
        isPro,
        daysSinceInstall: daysSinceInstall(),
      }),
    );
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void scheduleReminders(reminderCtx));
    return () => sub.remove();
  }, [ready, reminderCtx, isPro]);

  const setReminders = useCallback(async (on: boolean) => {
    if (!on) {
      await disableReminders();
      setRemindersState(false);
      return 'off' as const;
    }
    const ok = await enableReminders(reminderCtx);
    setRemindersState(ok);
    return ok ? ('on' as const) : ('blocked' as const);
  }, [reminderCtx]);

  const dismissPending = useCallback(() => {
    settlePending();
    refreshDisk();
  }, [settlePending, refreshDisk]);

  const openPhotos = useCallback(async () => {
    if (Platform.OS !== 'ios') {
      Linking.openURL('content://media/internal/images/media').catch(() => Linking.openSettings());
      return;
    }
    // The steps also appear as a banner on top of Photos, for when iOS stops at the wrong screen.
    await showPhotosHint();
    for (const url of [RECENTLY_DELETED_URL, 'photos-redirect://']) {
      try {
        await Linking.openURL(url);
        return;
      } catch {}
    }
    Linking.openSettings();
  }, []);

  const dispatchScan = useCallback((event: Parameters<typeof reduceScanUi>[1]) => {
    const next = reduceScanUi(scanUiRef.current, event);
    scanUiRef.current = next;
    setScanUi(next);
    return next;
  }, []);

  const scanning = scanUi.scanning;
  const progress = scanUi.progress;

  const scan = useCallback(async () => {
    // Strict single-flight lock: never cancel or restart an already-running scan.
    if (isScanLocked() || scanInFlightRef.current || scanUiRef.current.scanning) return;
    let a = access;
    if (a === 'unknown' || a === 'denied') a = await requestAccess();
    if (a !== 'granted' && a !== 'limited') return;
    if (scanInFlightRef.current || scanUiRef.current.scanning || !tryAcquireScanLock()) return;

    scanInFlightRef.current = true;
    const local = { cancelled: false };
    signal.current = local;
    const started = dispatchScan({ type: 'start' });
    const generation = started.generation;
    const t0 = Date.now();
    cue('scan_start');
    void track.scanStarted(resultRef.current ? 'manual' : 'auto');
    void startScanActivity();
    let gbFound = 0;
    let pings = 0;
    let scanError: string | null = null;

    // If contacts permission is already granted, silently scan duplicate contacts in parallel.
    contactsLiveRef.current = { count: 0, pct: 0 };
    void (async () => {
      try {
        const cPerm = await getContactsPermissionStatus();
        if (cPerm !== 'granted' || local.cancelled) return;
        contactsLiveRef.current = { count: 0, pct: 25 };
        const { groups } = await scanDuplicateContacts();
        if (local.cancelled) return;
        const extra = duplicateContactsExtraCount(groups);
        contactsLiveRef.current = { count: extra, pct: 100 };
        setDuplicateContactsCount(extra);
      } catch {}
    })();

    try {
      const r = await scanLibrary(
        (next) => {
          if (local.cancelled) return;
          const merged = {
            ...next,
            live: {
              ...next.live,
              duplicateContacts: contactsLiveRef.current.count,
              contactsPct: contactsLiveRef.current.pct,
            },
          };
          dispatchScan({ type: 'progress', generation, progress: merged });
          const laPhase = next.phase === 'grouping' ? 'reading' : next.phase;
          updateScanActivity(laPhase, next.done, next.total, Math.max(gbFound, next.live.reclaimBytes) / 1e9);
        },
        local,
        (partial) => {
          // Stream stage results straight onto Home; a cancelled or superseded scan never paints.
          if (!shouldKeepScanResult(scanUiRef.current, generation, local.cancelled)) return;
          resultRef.current = partial;
          setResult(partial);
          gbFound = reclaimableBytes(partial);
          if (pings++ < 3) cue('discovery_ping');
        },
      );
      if (shouldKeepScanResult(scanUiRef.current, generation, local.cancelled)) {
        resultRef.current = r;
        setResult(r);
        gbFound = reclaimableBytes(r);
        setCachedSummary(summarizeNow(r, duplicateContactsRef.current));
        void saveSummary(r, duplicateContactsRef.current);
        void track.scanCompleted({
          durationMs: Date.now() - t0,
          photos: r.photoCount,
          videos: r.videoCount,
          duplicateGroups: r.duplicates.length,
          cacheHits: r.stats?.cacheHits,
        });
      }
    } catch (e) {
      scanError = e instanceof Error ? e.message : 'Scan failed';
      recordNonFatal(e, 'scan');
    } finally {
      if (signal.current === local) {
        releaseScanLock();
        scanInFlightRef.current = false;
      }
      dispatchScan({ type: 'finish', generation, cancelled: local.cancelled, error: scanError });
      void endScanActivity(gbFound / 1e9);
      refreshDisk();
    }
  }, [access, requestAccess, refreshDisk, dispatchScan, setDuplicateContactsCount]);

  // App-level once-per-launch auto-scan: survives tab/screen switches without restarting or resetting.
  useEffect(() => {
    if (!ready || !onboarded || hasAutoScannedRef.current) return;
    if (access !== 'granted' && access !== 'limited') return;
    if (scanInFlightRef.current || scanUiRef.current.scanning || resultRef.current) return;
    hasAutoScannedRef.current = true;
    void scan();
  }, [ready, onboarded, access, scan]);

  // Keep the Home Screen widget's App Group snapshot fresh (no-op off iOS / without the native module).
  const widgetReclaim = result ? reclaimableBytes(result) : cachedSummaryReclaim(cachedSummary);
  useEffect(() => {
    syncWidgetSnapshot(disk.used, disk.total, widgetReclaim);
  }, [disk.used, disk.total, widgetReclaim]);

  const cancelScan = useCallback(() => {
    // Drop the dashboard back to idle before the native page call returns.
    signal.current.cancelled = true;
    releaseScanLock();
    scanInFlightRef.current = false;
    dispatchScan({ type: 'cancel' });
  }, [dispatchScan]);

  const patch = (fn: (rows: CleanRow[]) => CleanRow[], extra: Partial<Cleaning> = {}) =>
    setCleaning((c) => (c ? { ...c, ...extra, rows: fn(c.rows) } : c));

  /** A cleanup win: funnel analytics + daily streak (one increment per local day). */
  const recordWin = useCallback((items: number, bytes: number, mode: 'delete' | 'convert') => {
    void track.cleanupCompleted({ items, bytes, mode });
    if (bytes > 0) void track.gbFreed(bytes);
    const { state, incremented } = recordCleanupDay(streakRef.current, new Date());
    if (!incremented) return;
    streakRef.current = state;
    setStreakState(state);
    void saveStreak(state);
    void track.streakDay(state.current, state.best);
  }, []);

  const clean = useCallback(async (plan: CleanPlan): Promise<number> => {
    const rows: CleanRow[] = plan.map(({ kind, items }) => ({
      kind,
      count: kind === 'temp' ? 0 : items.length,
      bytes: items.reduce((n, i) => n + i.size, 0),
      done: 0,
      status: 'pending',
    }));
    setCleaning({ rows, phase: 'working', freed: 0, mode: 'delete' });
    let freed = 0;
    let freedNow = 0;

    try {
      const ti = plan.findIndex((p) => p.kind === 'temp');
      if (ti >= 0) {
        patch((r) => r.map((x, i) => (i === ti ? { ...x, status: 'active' } : x)));
        const n = await clearTemp((done, total, bytes) =>
          patch((r) => r.map((x, i) => (i === ti ? { ...x, done, count: total, bytes } : x))),
        );
        freed += n;
        freedNow += n;
        patch((r) => r.map((x, i) => (i === ti ? { ...x, status: 'done', bytes: n } : x)));
      }

      const media = plan.filter((p) => p.kind !== 'temp');
      const all = media.flatMap((p) => p.items);
      if (all.length) {
        patch((r) => r.map((x) => (x.kind === 'temp' ? x : { ...x, status: 'active', note: 'Waiting for your confirmation…' })));
        const ok = await deleteItems(all);
        if (!ok) {
          patch((r) => r.map((x) => (x.kind === 'temp' ? x : { ...x, status: 'cancelled', note: 'Cancelled. Nothing was deleted.' })), {
            phase: 'cancelled',
            freed,
          });
          addFreed(freedNow);
          refreshDisk();
          return ti >= 0 ? 1 : 0;
        }
        cue('delete');
        const gone = new Set(all.map((i) => i.id));
        const mediaBytes = all.reduce((n, i) => n + i.size, 0);
        freed += mediaBytes;
        freedNow += mediaBytes;
        for (let i = 0; i < media.length; i++) {
          patch((r) => r.map((x) => (x.kind === media[i].kind ? { ...x, status: 'done', done: x.count, note: undefined } : x)));
          await new Promise((res) => setTimeout(res, 350));
        }
        setResult((r) => {
          if (!r) return r;
          const updated: ScanResult = {
            ...r,
            photoCount: Math.max(0, r.photoCount - all.filter((i) => !i.isVideo).length),
            videoCount: Math.max(0, r.videoCount - all.filter((i) => i.isVideo).length),
            screenshots: r.screenshots.filter((i) => !gone.has(i.id)),
            largeVideos: r.largeVideos.filter((i) => !gone.has(i.id)),
            livePhotos: r.livePhotos.filter((i) => !gone.has(i.id)),
            duplicates: r.duplicates
              .map((g) => ({ ...g, items: g.items.filter((i) => !gone.has(i.id)) }))
              .filter((g) => g.items.length > 1),
          };
          resultRef.current = updated;
          const nextSummary = summarizeNow(updated, duplicateContactsRef.current);
          setCachedSummary(nextSummary);
          void saveSummaryDirect(nextSummary);
          return updated;
        });
        if (Platform.OS === 'ios' && mediaBytes > 0) {
          freedNow -= mediaBytes;
          const baselineFree = pending?.baselineFree ?? (await getDiskInfo()).free;
          const next = { bytes: mediaBytes + (pending?.bytes ?? 0), baselineFree };
          setPending(next);
          AsyncStorage.setItem(KEYS.pending, JSON.stringify(next)).catch(() => {});
        }
      }

      const count = plan.reduce((n, p) => n + (p.kind === 'temp' ? 0 : p.items.length), 0);
      setLastFreed({ bytes: freed, count, action: 'delete' });
      addFreed(freedNow);
      addItems(count);
      recordWin(count, freed, 'delete');
      patch((r) => r, { phase: 'finished', freed });
      refreshDisk();
      pollDisk();
      return all.length + (ti >= 0 ? 1 : 0);
    } catch {
      patch((r) => r, { phase: 'error', freed });
      refreshDisk();
      return 0;
    }
  }, [pending, refreshDisk, pollDisk, addFreed, addItems, recordWin]);

  const convertLive = useCallback(async (items: Item[], videoBytes = 0) => {
    const { convertToStills } = await import('live-photo-convert');
    const count = items.length;
    const estimate = videoBytes > 0 ? videoBytes : items.reduce((n, i) => n + i.size, 0);
    setCleaning({
      rows: [{ kind: 'live', count, bytes: estimate, done: 0, status: 'active', note: 'Waiting for your confirmation…' }],
      phase: 'working',
      freed: 0,
      mode: 'convert',
    });
    try {
      const outcome = await convertToStills(items.map((i) => i.id));
      const doneIds = new Set(outcome.convertedIds);
      if (outcome.pendingIds.length) {
        await AsyncStorage.setItem(KEYS.convertPending, JSON.stringify(outcome.pendingIds));
      } else {
        await AsyncStorage.removeItem(KEYS.convertPending);
      }
      if (doneIds.size === 0) {
        const cancelled = outcome.pendingIds.length > 0;
        setCleaning({
          rows: [{ kind: 'live', count, bytes: estimate, done: 0, status: cancelled ? 'cancelled' : 'done', note: cancelled ? 'You cancelled the confirmation.' : 'Nothing was converted.' }],
          phase: cancelled ? 'cancelled' : 'error',
          freed: 0,
          mode: 'convert',
        });
        return;
      }
      const saved = outcome.videoBytesSaved || items.filter((i) => doneIds.has(i.id)).reduce((n, i) => n + i.size, 0);
      setResult(
        (r) =>
          r && {
            ...r,
            livePhotos: r.livePhotos.filter((i) => !doneIds.has(i.id)),
            duplicates: r.duplicates
              .map((g) => ({ ...g, items: g.items.filter((i) => !doneIds.has(i.id)) }))
              .filter((g) => g.items.length > 1),
          },
      );
      setLastFreed({ bytes: saved, count: doneIds.size, action: 'convert' });
      recordWin(doneIds.size, saved, 'convert');
      setCleaning({
        rows: [{ kind: 'live', count: doneIds.size, bytes: saved, done: doneIds.size, status: 'done' }],
        phase: 'finished',
        freed: saved,
        mode: 'convert',
      });
      refreshDisk();
      pollDisk();
    } catch {
      setCleaning({
        rows: [{ kind: 'live', count, bytes: estimate, done: 0, status: 'cancelled', note: 'Nothing was converted.' }],
        phase: 'error',
        freed: 0,
        mode: 'convert',
      });
    }
  }, [refreshDisk, pollDisk, recordWin]);

  const spendFree = useCallback((items: number) => {
    if (items <= 0 || proFeaturesRef.current) return;
    const next = consumeAllowance(allowanceRef.current, items, new Date());
    allowanceRef.current = next;
    setAllowance(next);
    AsyncStorage.setItem(KEYS.allowance, JSON.stringify(next)).catch(() => {});
  }, []);

  const freeLeftNow = () => remainingFree(allowanceRef.current, new Date());

  const startClean = useCallback(
    (plan: CleanPlan) => {
      const hasTemp = plan.some((p) => p.kind === 'temp');
      const mediaCount = plan.reduce((n, p) => n + (p.kind === 'temp' ? 0 : p.items.length), 0);
      const total = mediaCount + (hasTemp ? 1 : 0);
      if (total <= 0) return;
      const run = (p: CleanPlan, counts: boolean) => {
        router.push('/cleaning');
        void clean(p).then((done) => {
          if (counts) spendFree(done);
        });
      };
      const remaining = freeLeftNow();
      const d = decideGate({ isPro: proFeaturesRef.current, feature: 'delete', count: total, remaining });
      if (!d.needsPaywall) return run(plan, d.countsAgainstAllowance);
      const upgrade = (placement: 'daily-limit' | 'pro') => {
        void track.quotaHit(placement, d.blocked);
        afterUnlock.current = plan;
        afterUnlockConvert.current = null;
        router.push({ pathname: '/paywall', params: { placement } });
      };
      if (shouldOpenDailyLimit({ isPro: proFeaturesRef.current, remaining, count: total })) return upgrade('daily-limit');
      const freePlan = takeAcrossGroups(plan, d.freeNow - (hasTemp ? 1 : 0), (g) => g.kind === 'temp');
      const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] = [{ text: 'Not now', style: 'cancel' }];
      if (d.freeNow > 0) buttons.push({ text: `Clean ${d.freeNow.toLocaleString('en-US')} free`, onPress: () => run(freePlan, true) });
      buttons.push({ text: 'See Pro', onPress: () => upgrade('pro') });
      Alert.alert('Keep going with Pro', crossLimitMessage(d.freeNow, mediaCount || total), buttons);
    },
    [clean, spendFree],
  );

  const startConvert = useCallback(
    (items: Item[], videoBytes = 0) => {
      if (!items.length) return;
      if (Platform.OS !== 'ios') {
        Alert.alert('Available on iPhone', 'Convert to still uses Live Photos and is available on iPhone.');
        return;
      }
      if (access === 'limited' || access === 'denied' || access === 'unknown') {
        Alert.alert('Full photo access needed', 'Converting a Live Photo to a still needs access to your whole library so the still can keep its album and details.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Allow access', onPress: () => void requestAccess() },
        ]);
        return;
      }
      void (async () => {
        const rewarded = await rewardedConvertActive();
        const d = decideGate({ isPro: isProRef.current || rewarded, feature: 'convert', count: items.length, remaining: 0 });
        if (!d.needsPaywall) {
          router.push('/cleaning');
          void convertLive(items, videoBytes);
          return;
        }
        afterUnlockConvert.current = { items, videoBytes };
        afterUnlock.current = null;
        router.push({ pathname: '/paywall', params: { placement: 'convert' } });
      })();
    },
    [access, requestAccess, convertLive],
  );

  const completeUnlock = useCallback(() => {
    const plan = afterUnlock.current;
    const convert = afterUnlockConvert.current;
    afterUnlock.current = null;
    afterUnlockConvert.current = null;
    if (convert) {
      router.replace('/cleaning');
      void convertLive(convert.items, convert.videoBytes);
      return;
    }
    if (plan) {
      router.replace('/cleaning');
      void clean(plan);
      return;
    }
    router.replace('/');
  }, [clean, convertLive]);

  const manageLimited = useCallback(async () => {
    try {
      await MediaLibrary.presentPermissionsPickerAsync(['photo', 'video']);
    } catch {}
  }, []);

  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2).getTime();
    const t = setTimeout(() => setDayTick((n) => n + 1), Math.max(1000, midnight - now.getTime()));
    return () => clearTimeout(t);
  }, [dayTick]);

  const freeLeft = useMemo(() => {
    void dayTick;
    return hasProFeatures(isPro, Platform.OS) ? Number.POSITIVE_INFINITY : remainingFree(allowance, new Date());
  }, [allowance, dayTick, isPro]);

  const value = useMemo<Ctx>(
    () => ({
      ready, onboarded, finishOnboarding, paywallPending, clearPaywallPending, access, canAskAgain, requestAccess,
      openSettings: () => Linking.openSettings(), manageLimited,
      disk, refreshDisk, scanning, progress, result, scan, cancelScan, cleaning, startClean, startConvert, completeUnlock, isPro, freeLeft,
      tempSize, pending, dismissPending, openPhotos, reminders, setReminders, lifetimeFreed, lifetimeItems, lastFreed,
      cachedSummary, streak: streakShown, newClutter, duplicateContactsCount, setDuplicateContactsCount,
    }),
    [ready, onboarded, finishOnboarding, paywallPending, clearPaywallPending, access, canAskAgain, requestAccess, manageLimited, disk, refreshDisk, scanning, progress, result, scan, cancelScan, cleaning, startClean, startConvert, completeUnlock, isPro, freeLeft, tempSize, pending, dismissPending, openPhotos, reminders, setReminders, lifetimeFreed, lifetimeItems, lastFreed, cachedSummary, streakShown, newClutter, duplicateContactsCount, setDuplicateContactsCount],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

function cachedSummaryReclaim(c: { reclaimBytes: number } | null | undefined): number {
  return c ? c.reclaimBytes : 0;
}
