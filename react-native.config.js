/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');

function resolveFirebaseFiles() {
  const firebaseDir = path.join(__dirname, 'firebase');
  const iosLocal = path.join(firebaseDir, 'GoogleService-Info.plist');
  const androidLocal = path.join(firebaseDir, 'google-services.json');
  const iosEnv = process.env.GOOGLE_SERVICE_INFO_PLIST;
  const androidEnv = process.env.GOOGLE_SERVICES_JSON;
  const ios = (iosEnv && fs.existsSync(iosEnv) ? iosEnv : null) ?? (fs.existsSync(iosLocal) ? iosLocal : null);
  const android =
    (androidEnv && fs.existsSync(androidEnv) ? androidEnv : null) ?? (fs.existsSync(androidLocal) ? androidLocal : null);
  return { enabled: !!(ios && android) };
}

const { enabled } = resolveFirebaseFiles();
const firebasePackages = ['@react-native-firebase/app', '@react-native-firebase/analytics', '@react-native-firebase/crashlytics'];

/** @type {import('@react-native-community/cli-types').Config} */
module.exports = {
  dependencies: enabled
    ? {}
    : Object.fromEntries(firebasePackages.map((name) => [name, { platforms: { android: null, ios: null } }])),
};