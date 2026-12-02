// Temporary: leave the OneSignal App Group out of the iOS build.
//
// onesignal-expo-plugin puts group.<bundle>.onesignal on the app and on its
// notification service extension. That group has to be registered in the
// Apple Developer portal and added to both App IDs, which EAS can only do with
// an Apple ID password login, not with the App Store Connect API key the
// builds use. Until the group is registered, the profiles cannot carry it and
// the build fails. Push still works without it; OneSignal only uses the group
// for badge counts and delivery confirmations.
//
// To bring the group back: register it in the portal, enable App Groups on
// com.krosz.klenzer and com.krosz.klenzer.OneSignalNotificationServiceExtension
// with that group, then remove this plugin from app.json.
const fs = require('fs');
const path = require('path');
const { withEntitlementsPlist, withDangerousMod } = require('expo/config-plugins');

const KEY = 'com.apple.security.application-groups';
const NSE = 'OneSignalNotificationServiceExtension';

module.exports = function withoutOneSignalAppGroup(config) {
  config = withEntitlementsPlist(config, (cfg) => {
    delete cfg.modResults[KEY];
    return cfg;
  });
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, NSE, `${NSE}.entitlements`);
      if (fs.existsSync(file)) {
        const plist = fs.readFileSync(file, 'utf8')
          .replace(/\s*<key>com\.apple\.security\.application-groups<\/key>\s*<array>[\s\S]*?<\/array>/, '');
        fs.writeFileSync(file, plist);
      }
      return cfg;
    },
  ]);
  const exts = config.extra?.eas?.build?.experimental?.ios?.appExtensions;
  if (Array.isArray(exts)) {
    for (const e of exts) if (e?.entitlements) delete e.entitlements[KEY];
  }
  return config;
};
