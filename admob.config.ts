/**
 * Google AdMob config for Klenzer. Unit ids are per platform in `admob.ids*.ts`; app ids are in `app.json`.
 * Firebase Remote Config may override unit IDs (see `src/lib/adRemoteConfig.ts`).
 */
export { ADMOB_PUBLISHER_PREFIX, ADMOB_TEST_UNITS, ADMOB_UNITS } from './admob.ids';

/** Full-screen ad caps (ms / count per session) — Remote Config may override. */
export const ADMOB_CAPS_DEFAULT = {
  fullscreenIntervalMs: 3 * 60 * 1000,
  fullscreenSessionCap: 3,
} as const;
