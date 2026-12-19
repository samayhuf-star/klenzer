/**
 * Expo config plugin: adds the KlenzerWidgets WidgetKit extension (Home Screen widget + Live Activity /
 * Dynamic Island) to the generated iOS project. Runs on any OS during `expo prebuild`; no Xcode needed.
 *
 * - Copies targets/KlenzerWidgets/*.swift into ios/KlenzerWidgets/
 * - Writes the extension Info.plist + entitlements (App Group)
 * - Adds the app-extension target, build phases, embed phase and target dependency to the Xcode project
 * - Makes sure the main app has NSSupportsLiveActivities and the App Group entitlement
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withXcodeProject, withInfoPlist, withEntitlementsPlist } = require('@expo/config-plugins');

const TARGET = 'KlenzerWidgets';
const GROUP = 'group.com.krosz.klenzer.shared';
const DEPLOYMENT_TARGET = '16.2';

const infoPlist = () => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleDevelopmentRegion</key>
	<string>$(DEVELOPMENT_LANGUAGE)</string>
	<key>CFBundleDisplayName</key>
	<string>Klenzer</string>
	<key>CFBundleExecutable</key>
	<string>$(EXECUTABLE_NAME)</string>
	<key>CFBundleIdentifier</key>
	<string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
	<key>CFBundleInfoDictionaryVersion</key>
	<string>6.0</string>
	<key>CFBundleName</key>
	<string>$(PRODUCT_NAME)</string>
	<key>CFBundlePackageType</key>
	<string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
	<key>CFBundleShortVersionString</key>
	<string>$(MARKETING_VERSION)</string>
	<key>CFBundleVersion</key>
	<string>$(CURRENT_PROJECT_VERSION)</string>
	<key>NSExtension</key>
	<dict>
		<key>NSExtensionPointIdentifier</key>
		<string>com.apple.widgetkit-extension</string>
	</dict>
</dict>
</plist>
`;

const entitlements = () => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.security.application-groups</key>
	<array>
		<string>${GROUP}</string>
	</array>
</dict>
</plist>
`;

function withAppSettings(config) {
  config = withInfoPlist(config, (c) => {
    c.modResults.NSSupportsLiveActivities = true;
    return c;
  });
  return withEntitlementsPlist(config, (c) => {
    const groups = new Set(c.modResults['com.apple.security.application-groups'] || []);
    groups.add(GROUP);
    c.modResults['com.apple.security.application-groups'] = [...groups];
    return c;
  });
}

function withFiles(config) {
  return withDangerousMod(config, [
    'ios',
    (c) => {
      const src = path.join(c.modRequest.projectRoot, 'targets', TARGET);
      const dest = path.join(c.modRequest.platformProjectRoot, TARGET);
      fs.mkdirSync(dest, { recursive: true });
      for (const f of fs.readdirSync(src)) {
        if (f.endsWith('.swift')) fs.copyFileSync(path.join(src, f), path.join(dest, f));
      }
      fs.writeFileSync(path.join(dest, 'Info.plist'), infoPlist());
      fs.writeFileSync(path.join(dest, `${TARGET}.entitlements`), entitlements());
      return c;
    },
  ]);
}

function withTarget(config) {
  return withXcodeProject(config, (c) => {
    const proj = c.modResults;
    if (proj.pbxTargetByName(TARGET)) return c;

    const bundleId = `${c.ios.bundleIdentifier}.${TARGET}`;
    const projectRoot = c.modRequest.projectRoot;
    const swiftFiles = fs
      .readdirSync(path.join(projectRoot, 'targets', TARGET))
      .filter((f) => f.endsWith('.swift'));

    const mainTarget = proj.getFirstTarget();
    const target = proj.addTarget(TARGET, 'app_extension', TARGET, bundleId);

    // Build phases for the extension.
    proj.addBuildPhase(swiftFiles, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
    proj.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', target.uuid);
    proj.addBuildPhase(['SwiftUI.framework', 'WidgetKit.framework'], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);

    // File group shown in Xcode.
    const groupFiles = [...swiftFiles, 'Info.plist', `${TARGET}.entitlements`];
    const group = proj.addPbxGroup(groupFiles, TARGET, TARGET);
    const mainGroupId = proj.getFirstProject().firstProject.mainGroup;
    proj.addToPbxGroup(group.uuid, mainGroupId);

    // addTarget already embeds the .appex in the app's "Copy Files" (plugins) phase; just add the dependency.
    proj.addTargetDependency(mainTarget.uuid, [target.uuid]);

    // addPbxGroup registers Info.plist / .entitlements as bundle resources; they must not be.
    const buildFiles = proj.pbxBuildFileSection();
    const resPhases = proj.hash.project.objects.PBXResourcesBuildPhase || {};
    for (const [key, phase] of Object.entries(resPhases)) {
      if (key.endsWith('_comment') || !phase.files) continue;
      phase.files = phase.files.filter((f) => {
        const comment = f.comment || '';
        // Only strip this extension's own Info.plist / .entitlements — NEVER GoogleService-Info.plist!
        const hit = comment === 'Info.plist in Resources' || comment === `${TARGET}.entitlements in Resources`;
        if (hit) {
          delete buildFiles[f.value];
          delete buildFiles[`${f.value}_comment`];
        }
        return !hit;
      });
    }

    // Build settings.
    const version = c.version || '1.0.0';
    const build = (c.ios && c.ios.buildNumber) || '1';
    const configs = proj.pbxXCBuildConfigurationSection();
    const listId = target.pbxNativeTarget.buildConfigurationList;
    const list = proj.pbxXCConfigurationList()[listId];
    for (const ref of list.buildConfigurations) {
      const s = configs[ref.value].buildSettings;
      Object.assign(s, {
        PRODUCT_BUNDLE_IDENTIFIER: `"${bundleId}"`,
        PRODUCT_NAME: '"$(TARGET_NAME)"',
        INFOPLIST_FILE: `${TARGET}/Info.plist`,
        CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
        CODE_SIGN_STYLE: 'Automatic',
        SWIFT_VERSION: '5.0',
        IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
        TARGETED_DEVICE_FAMILY: '"1,2"',
        MARKETING_VERSION: version,
        CURRENT_PROJECT_VERSION: build,
        SKIP_INSTALL: 'YES',
        GENERATE_INFOPLIST_FILE: 'NO',
        LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
        CLANG_ENABLE_MODULES: 'YES',
        SWIFT_EMIT_LOC_STRINGS: 'YES',
      });
      if (c.ios && c.ios.appleTeamId) s.DEVELOPMENT_TEAM = c.ios.appleTeamId;
    }
    // Drop any orphaned build-file entries for our plist / entitlements.
    for (const key of Object.keys(buildFiles)) {
      if (key.endsWith('_comment')) continue;
      const ref = buildFiles[key].fileRef_comment;
      if (ref === 'Info.plist' || ref === `${TARGET}.entitlements`) {
        delete buildFiles[key];
        delete buildFiles[`${key}_comment`];
      }
    }
    return c;
  });
}

module.exports = function withKlenzerWidgets(config) {
  config = withAppSettings(config);
  config = withFiles(config);
  config = withTarget(config);
  return config;
};
