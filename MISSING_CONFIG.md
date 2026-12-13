# Missing local configuration

The following files are **gitignored** and were not present in this workspace when the native monetization work landed. Add them before running `eas build` or shipping to TestFlight / Play.

## Firebase (`config/firebase/`)

Place both platform config files from the Firebase console (Project settings → Your apps):

| File | Purpose |
|------|---------|
| `config/firebase/google-services.json` | Android Firebase + Analytics |
| `config/firebase/GoogleService-Info.plist` | iOS Firebase + Analytics |

`app.json` points the `@react-native-firebase/app` config plugin at these paths. Without them, **prebuild fails** and analytics events (`onboarding_step_N`, `onboarding_complete`, `paywall_shown`, `purchase_started`, `purchase_completed`) stay no-ops at runtime.

## AdMob

**Ad units:** Production unit IDs live in `admob.config.ts` under `ADMOB_UNITS`. `__DEV__` builds use Google’s official test units; release builds use production defaults. Optional Firebase Remote Config overrides (same in dev and release):

- `admob_banner_unit_id`
- `admob_interstitial_unit_id`
- `admob_rewarded_unit_id`
- `admob_native_unit_id`
- `admob_app_open_unit_id`
- `admob_fullscreen_interval_ms` (default `180000`)
- `admob_fullscreen_session_cap` (default `3`)

**AdMob app IDs (`~…`):** Android is set (`ca-app-pub-1744216572388334~7303268657` in `ADMOB_APP_IDS` and `app.json` → `react-native-google-mobile-ads` `androidAppId`). **iOS is still pending** — `ADMOB_APP_IDS.ios` and `app.json` `iosAppId` remain Google test placeholders until you add the Klenzer iOS AdMob app ID from the console.

## Store screenshots (web demo)

For marketing captures without a simulator, run Expo web with `EXPO_PUBLIC_SCREENSHOT_DEMO=1` (and `__DEV__` only — never in production). Open any route with `?demo=1` once per tab, or use `scripts/capture-store-web.mjs` after `npx expo start --web`. Demo assets are served from `public/demo/` and `public/mascot/`.

## OneSignal journeys

The app tags subscribers with `klenzer_remote_daily_cap: 3`. In the OneSignal dashboard, keep automated journeys to **2–3 helpful messages per day** for opted-in users.