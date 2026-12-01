/** Fields the OneSignal SDK needs at startup. Kept tiny so tests can run without the native module. */
export type OneSignalStartup = {
  setConsentRequired: (required: boolean) => void;
  initialize: (appId: string) => void;
};

/**
 * Public OneSignal App ID resolution.
 * EAS inlines `EXPO_PUBLIC_ONESIGNAL_APP_ID`. `app.json` `extra.oneSignalAppId` is the next source.
 * `fallback` is the in-repo config constant, used by local Expo starts that have neither.
 */
export function resolveOneSignalAppId(sources: {
  env?: string | null;
  extra?: string | null;
  fallback?: string | null;
}): string {
  for (const value of [sources.env, sources.extra, sources.fallback]) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return '';
}

/**
 * OneSignal's startup order: require consent before the App ID is set, then initialize.
 * An empty App ID is a no-op so a missing config cannot throw during launch.
 */
export function startOneSignalSdk(os: OneSignalStartup, appId: string): boolean {
  const id = appId.trim();
  if (!id) return false;
  os.setConsentRequired(true);
  os.initialize(id);
  return true;
}
