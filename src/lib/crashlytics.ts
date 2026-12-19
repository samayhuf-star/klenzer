import { ensureFirebaseReady } from './firebaseConfig';

declare const __DEV__: boolean | undefined;

/**
 * Crashlytics wrapper. Jest, Expo Go, web and builds without Firebase config all no-op:
 * every call is wrapped, so reporting a crash can never cause one.
 */
type Mod = typeof import('@react-native-firebase/crashlytics');
let cached: { mod: Mod; inst: ReturnType<Mod['getCrashlytics']> } | null = null;
let failed = false;

async function crashlytics() {
  if (cached) return cached;
  if (failed) return null;
  try {
    if (!(await ensureFirebaseReady())) {
      failed = true;
      return null;
    }
    const { getApp } = await import('@react-native-firebase/app');
    const mod = (await import('@react-native-firebase/crashlytics')) as Mod;
    cached = { mod, inst: mod.getCrashlytics(getApp()) };
    return cached;
  } catch {
    failed = true;
    return null;
  }
}

export function toError(e: unknown): Error {
  if (e instanceof Error) return e;
  try {
    return new Error(typeof e === 'string' ? e : JSON.stringify(e));
  } catch {
    return new Error('Unknown error');
  }
}

export async function initCrashlytics(): Promise<boolean> {
  const c = await crashlytics();
  if (!c) return false;
  try {
    await c.mod.setCrashlyticsCollectionEnabled(c.inst, true);
    return true;
  } catch {
    return false;
  }
}

/** Non-fatal helper: records a handled error with a short context tag. Never throws. */
export function recordNonFatal(error: unknown, context?: string): void {
  void (async () => {
    try {
      const err = toError(error);
      if (typeof __DEV__ !== 'undefined' && __DEV__) console.log('[klenzer-crashlytics] non-fatal', context ?? '', err.message);
      const c = await crashlytics();
      if (!c) return;
      if (context) c.mod.log(c.inst, `context: ${context}`);
      c.mod.recordError(c.inst, err, context);
    } catch {}
  })();
}

/** Used by the global error boundary / global handler. */
export function reportBoundaryError(error: unknown, componentStack?: string | null): void {
  void (async () => {
    try {
      const c = await crashlytics();
      if (!c) return;
      if (componentStack) c.mod.log(c.inst, `componentStack: ${componentStack.slice(0, 900)}`);
      c.mod.recordError(c.inst, toError(error), 'ErrorBoundary');
    } catch {}
  })();
}

export function setCrashAttribute(name: string, value: string): void {
  void (async () => {
    try {
      const c = await crashlytics();
      if (c) await c.mod.setAttribute(c.inst, name, value);
    } catch {}
  })();
}

export function breadcrumb(message: string): void {
  void (async () => {
    try {
      const c = await crashlytics();
      if (c) c.mod.log(c.inst, message);
    } catch {}
  })();
}
