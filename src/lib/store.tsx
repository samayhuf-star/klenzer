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
  GateVerb,
  normalizeAllowance,
  parseAllowance,
  ProFeature,
  remainingFree,
  shouldOpenDailyLimit,
  takeAcrossGroups,
} from './gating';
import { DiskInfo, getDiskInfo, getDiskInfoSync } from './disk';
import { Kind } from './kinds';
import { initIAP, onEntitlementChange, refreshEntitlements } from './purchases';
import { idleScanUi, reduceScanUi, ScanUi, shouldKeepScanResult } from './scan-session';
import { deleteItems, Item, Progress, ScanResult, scanLibrary } from './scanner';
import { clearTemp, tempBytes } from './temp';
import { disableReminders, enableReminders, permissionState, remindersPref, scheduleReminders } from './reminders';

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
  /** Contact merges and Secret Album adds: same daily allowance and paywall as deletes. */
  runGated: <T>(feature: ProFeature, items: T[], run: (items: T[]) => Promise<number>, verb?: GateVerb) => void;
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
  const signal = useRef({ cancelled: false });
  const allowanceRef = useRef<Allowance | null>(null);
  const isProRef = useRef(false);
  const afterUnlock = useRef<CleanPlan | null>(null);
  const afterUnlockConvert = useRef<{ items: Item[]; videoBytes: number } | null>(null);
  const afterUnlockAction = useRef<(() => void) | null>(null);

  useEffect(() => {
    isProRef.current = isPro;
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
        await initIAP();
        const pro = await refreshEntitlements();
        if (alive) {
          setIsPro(pro);
          if (pro) {
            setPaywallPending(false);
            AsyncStorage.removeItem(KEYS.paywallPending).catch(() => {});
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
    setPaywallPending(true);
    AsyncStorage.multiSet([
      [KEYS.onboarded, '1'],
      [KEYS.paywallPending, '1'],
    ]).catch(() => {});
  }, []);

  const clearPaywallPending = useCallback(() => {
    setPaywallPending(false);
    AsyncStorage.removeItem(KEYS.paywallPending).catch(() => {});
  }, []);

  const requestAccess = useCallback(async () => {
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

  useEffect(() => {
    if (!ready) return;
    scheduleReminders({ pendingBytes: pending?.bytes });
    const sub = AppState.addEventListener('change', (st) => st === 'active' && scheduleReminders({ pendingBytes: pending?.bytes }));
    return () => sub.remove();
  }, [ready, pending?.bytes]);

  const setReminders = useCallback(async (on: boolean) => {
    if (!on) {
      await disableReminders();
      setRemindersState(false);
      return 'off' as const;
    }
    const ok = await enableReminders(pending?.bytes);
    setRemindersState(ok);
    return ok ? ('on' as const) : ('blocked' as const);
  }, [pending?.bytes]);

  const dismissPending = useCallback(() => {
    settlePending();
    refreshDisk();
  }, [settlePending, refreshDisk]);

  const openPhotos = useCallback(async () => {
    if (Platform.OS !== 'ios') {
      Linking.openURL('content://media/internal/images/media').catch(() => Linking.openSettings());
      return;
    }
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
    let a = access;
    if (a === 'unknown' || a === 'denied') a = await requestAccess();
    if (a !== 'granted' && a !== 'limited') return;
    signal.current.cancelled = true;
    const local = { cancelled: false };
    signal.current = local;
    const started = dispatchScan({ type: 'start' });
    const generation = started.generation;
    try {
      const r = await scanLibrary((next) => {
        if (local.cancelled) return;
        dispatchScan({ type: 'progress', generation, progress: next });
      }, local);
      if (shouldKeepScanResult(scanUiRef.current, generation, local.cancelled)) setResult(r);
    } finally {
      dispatchScan({ type: 'finish', generation, cancelled: local.cancelled });
      refreshDisk();
    }
  }, [access, requestAccess, refreshDisk, dispatchScan]);

  const cancelScan = useCallback(() => {
    // Drop the dashboard back to idle before the native page call returns.
    signal.current.cancelled = true;
    dispatchScan({ type: 'cancel' });
  }, [dispatchScan]);

  const patch = (fn: (rows: CleanRow[]) => CleanRow[], extra: Partial<Cleaning> = {}) =>
    setCleaning((c) => (c ? { ...c, ...extra, rows: fn(c.rows) } : c));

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
        const gone = new Set(all.map((i) => i.id));
        const mediaBytes = all.reduce((n, i) => n + i.size, 0);
        freed += mediaBytes;
        freedNow += mediaBytes;
        for (let i = 0; i < media.length; i++) {
          patch((r) => r.map((x) => (x.kind === media[i].kind ? { ...x, status: 'done', done: x.count, note: undefined } : x)));
          await new Promise((res) => setTimeout(res, 350));
        }
        setResult(
          (r) =>
            r && {
              ...r,
              photoCount: r.photoCount - all.filter((i) => !i.isVideo).length,
              videoCount: r.videoCount - all.filter((i) => i.isVideo).length,
              screenshots: r.screenshots.filter((i) => !gone.has(i.id)),
              largeVideos: r.largeVideos.filter((i) => !gone.has(i.id)),
              livePhotos: r.livePhotos.filter((i) => !gone.has(i.id)),
              duplicates: r.duplicates
                .map((g) => ({ ...g, items: g.items.filter((i) => !gone.has(i.id)) }))
                .filter((g) => g.items.length > 1),
            },
        );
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
      patch((r) => r, { phase: 'finished', freed });
      refreshDisk();
      pollDisk();
      return all.length + (ti >= 0 ? 1 : 0);
    } catch {
      patch((r) => r, { phase: 'error', freed });
      refreshDisk();
      return 0;
    }
  }, [pending, refreshDisk, pollDisk, addFreed, addItems]);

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
  }, [refreshDisk, pollDisk]);

  const spendFree = useCallback((items: number) => {
    if (items <= 0 || isProRef.current) return;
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
      const d = decideGate({ isPro: isProRef.current, feature: 'delete', count: total, remaining });
      if (!d.needsPaywall) return run(plan, d.countsAgainstAllowance);
      const upgrade = (placement: 'daily-limit' | 'pro') => {
        afterUnlock.current = plan;
        afterUnlockConvert.current = null;
        afterUnlockAction.current = null;
        router.push({ pathname: '/paywall', params: { placement } });
      };
      if (shouldOpenDailyLimit({ isPro: isProRef.current, remaining, count: total })) return upgrade('daily-limit');
      const freePlan = takeAcrossGroups(plan, d.freeNow - (hasTemp ? 1 : 0), (g) => g.kind === 'temp');
      const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] = [{ text: 'Not now', style: 'cancel' }];
      if (d.freeNow > 0) buttons.push({ text: `Clean ${d.freeNow.toLocaleString('en-US')} free`, onPress: () => run(freePlan, true) });
      buttons.push({ text: 'See Pro', onPress: () => upgrade('pro') });
      Alert.alert('Daily free limit', crossLimitMessage(d.freeNow, mediaCount || total), buttons);
    },
    [clean, spendFree],
  );

  const runGated = useCallback(
    <T,>(feature: ProFeature, items: T[], run: (items: T[]) => Promise<number>, verb: GateVerb = 'clean') => {
      if (!items.length) return;
      const remaining = freeLeftNow();
      const d = decideGate({ isPro: isProRef.current, feature, count: items.length, remaining });
      const go = (subset: T[], counts: boolean) => {
        void run(subset)
          .then((done) => {
            if (counts) spendFree(done);
          })
          .catch(() => {});
      };
      if (!d.needsPaywall) return go(items, d.countsAgainstAllowance);
      const upgrade = (placement: 'daily-limit' | 'pro') => {
        afterUnlock.current = null;
        afterUnlockConvert.current = null;
        afterUnlockAction.current = () => go(items, false);
        router.push({ pathname: '/paywall', params: { placement } });
      };
      if (!d.countsAgainstAllowance) return upgrade('pro');
      if (shouldOpenDailyLimit({ isPro: isProRef.current, remaining, count: items.length })) return upgrade('daily-limit');
      const label = verb === 'merge' ? 'Merge' : verb === 'add' ? 'Add' : 'Clean';
      const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] = [{ text: 'Not now', style: 'cancel' }];
      if (d.freeNow > 0) buttons.push({ text: `${label} ${d.freeNow.toLocaleString('en-US')} free`, onPress: () => go(items.slice(0, d.freeNow), true) });
      buttons.push({ text: 'See Pro', onPress: () => upgrade('pro') });
      Alert.alert('Daily free limit', crossLimitMessage(d.freeNow, items.length, verb), buttons);
    },
    [spendFree],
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
      const d = decideGate({ isPro: isProRef.current, feature: 'convert', count: items.length, remaining: 0 });
      if (!d.needsPaywall) {
        router.push('/cleaning');
        void convertLive(items, videoBytes);
        return;
      }
      afterUnlockConvert.current = { items, videoBytes };
      afterUnlock.current = null;
      afterUnlockAction.current = null;
      router.push({ pathname: '/paywall', params: { placement: 'convert' } });
    },
    [access, requestAccess, convertLive],
  );

  const completeUnlock = useCallback(() => {
    const plan = afterUnlock.current;
    const convert = afterUnlockConvert.current;
    const action = afterUnlockAction.current;
    afterUnlock.current = null;
    afterUnlockConvert.current = null;
    afterUnlockAction.current = null;
    if (action) {
      router.back();
      action();
      return;
    }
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
    return isPro ? Number.POSITIVE_INFINITY : remainingFree(allowance, new Date());
  }, [allowance, dayTick, isPro]);

  const value = useMemo<Ctx>(
    () => ({
      ready, onboarded, finishOnboarding, paywallPending, clearPaywallPending, access, canAskAgain, requestAccess,
      openSettings: () => Linking.openSettings(), manageLimited,
      disk, refreshDisk, scanning, progress, result, scan, cancelScan, cleaning, startClean, startConvert, completeUnlock, runGated, isPro, freeLeft,
      tempSize, pending, dismissPending, openPhotos, reminders, setReminders, lifetimeFreed, lifetimeItems, lastFreed,
    }),
    [ready, onboarded, finishOnboarding, paywallPending, clearPaywallPending, access, canAskAgain, requestAccess, manageLimited, disk, refreshDisk, scanning, progress, result, scan, cancelScan, cleaning, startClean, startConvert, completeUnlock, runGated, isPro, freeLeft, tempSize, pending, dismissPending, openPhotos, reminders, setReminders, lifetimeFreed, lifetimeItems, lastFreed],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
