import type { ExpoConfig } from 'expo/config';
import fs from 'fs';
import path from 'path';

function resolveFirebaseFiles(): { ios?: string; android?: string; enabled: boolean } {
  const firebaseDir = path.join(__dirname, 'firebase');
  const iosLocal = path.join(firebaseDir, 'GoogleService-Info.plist');
  const androidLocal = path.join(firebaseDir, 'google-services.json');
  const iosEnv = process.env.GOOGLE_SERVICE_INFO_PLIST;
  const androidEnv = process.env.GOOGLE_SERVICES_JSON;

  const iosPath =
    (iosEnv && fs.existsSync(iosEnv) ? iosEnv : null) ?? (fs.existsSync(iosLocal) ? './firebase/GoogleService-Info.plist' : null);
  const androidPath =
    (androidEnv && fs.existsSync(androidEnv) ? androidEnv : null) ??
    (fs.existsSync(androidLocal) ? './firebase/google-services.json' : null);

  return {
    ios: iosPath ?? undefined,
    android: androidPath ?? undefined,
    enabled: !!(iosPath && androidPath),
  };
}

const firebase = resolveFirebaseFiles();

const firebasePlugins: ExpoConfig['plugins'] = firebase.enabled
  ? [
      '@react-native-firebase/app',
      [
        '@react-native-firebase/analytics',
        {
          ios: {
            withoutAdIdSupport: true,
          },
        },
      ],
      '@react-native-firebase/crashlytics',
    ]
  : [];

const config: ExpoConfig = {
  name: 'Ai Klenzer',
  slug: 'klenzer',
  scheme: 'klenzer',
  version: '1.3.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#F6E9FF',
  ios: {
    bundleIdentifier: 'com.krosz.klenzer',
    buildNumber: '33',
    supportsTablet: false,
    ...(firebase.ios ? { googleServicesFile: firebase.ios } : {}),
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      UIBackgroundModes: ['remote-notification'],
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
      ],
    },
    entitlements: {
      'aps-environment': 'production',
    },
  },
  android: {
    package: 'com.krosz.klenzer',
    versionCode: 33,
    ...(firebase.android ? { googleServicesFile: firebase.android } : {}),
    adaptiveIcon: {
      backgroundImage: './assets/android-icon-background.png',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: true,
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.ACCESS_MEDIA_LOCATION',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    permissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.POST_NOTIFICATIONS',
    ],
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    [
      'onesignal-expo-plugin',
      {
        mode: 'production',
        disableLocation: true,
      },
    ],
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#F6E9FF',
      },
    ],
    [
      'expo-media-library',
      {
        photosPermission:
          'Klenzer reads your photo library on this device to find duplicates, screenshots, Live Photos and large videos, and to convert a Live Photo to a still when you ask. Nothing is uploaded, and nothing is deleted until you confirm.',
        savePhotosPermission: 'Klenzer saves a still photo when you convert a Live Photo. Nothing is uploaded.',
        granularPermissions: ['photo', 'video'],
        isAccessMediaLocationEnabled: false,
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
        ...(firebase.enabled
          ? {
              ios: {
                // RN Firebase v27 (SPM) requires dynamic frameworks — static fails prebuild.
                useFrameworks: 'dynamic' as const,
              },
            }
          : {}),
      },
    ],
    'expo-web-browser',
    'expo-secure-store',
    'expo-iap',
    ...firebasePlugins,
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    router: {},
    eas: {
      projectId: 'c6034b7f-62d6-487e-aff1-f013636ae0b5',
    },
    privacyPolicyUrl: 'https://klenzer.online/klenzer-app/privacy/',
    oneSignalAppId: '6849a926-8ea6-4413-8531-b6fab30ce812',
    firebaseEnabled: firebase.enabled,
  },
  owner: 'krosz',
  description:
    'Klenzer is a private, on-device photo clutter cleaner. It finds duplicate photos, screenshots and large videos, and deletes only what you choose.',
};

export default config;