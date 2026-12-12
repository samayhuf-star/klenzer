# Missing local configuration

The following files are **gitignored** and were not present in this workspace when the native monetization work landed. Add them before running `eas build` or shipping to TestFlight / Play.

## Firebase (`config/firebase/`)

Place both platform config files from the Firebase console (Project settings → Your apps):

| File | Purpose |
|------|---------|
| `config/firebase/google-services.json` | Android Firebase + Analytics |
| `config/firebase/GoogleService-Info.plist` | iOS Firebase + Analytics |

`app.json` points the `@react-native-firebase/app` config plugin at these paths. Without them, **prebuild fails** and analytics events (`onboarding_step_N`, `onboarding_complete`, `paywall_shown`, `purchase_started`, `purchase_completed`) stay no-ops at runtime.

## AdMob production IDs

`admob.config.ts` ships with **Google test ad unit IDs** (each marked `TEST — replace with real`). Replace them before release, or override via Firebase Remote Config keys:

- `admob_banner_unit_id`
- `admob_interstitial_unit_id`
- `admob_rewarded_unit_id`
- `admob_native_unit_id`
- `admob_app_open_unit_id`
- `admob_fullscreen_interval_ms` (default `180000`)
- `admob_fullscreen_session_cap` (default `3`)

## OneSignal journeys

The app tags subscribers with `klenzer_remote_daily_cap: 3`. In the OneSignal dashboard, keep automated journeys to **2–3 helpful messages per day** for opted-in users.