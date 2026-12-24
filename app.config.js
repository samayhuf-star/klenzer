/**
 * app.json stays the source of truth. A copy of the config is embedded in the finished app, so an iPhone build drops the
 * settings that belong to the other platform (package name, permissions, ad app id) before that happens.
 * EAS sets EAS_BUILD_PLATFORM; Xcode sets PLATFORM_NAME while it embeds the config.
 */
const forIos = () => process.env.EAS_BUILD_PLATFORM === 'ios' || /^(iphone|macosx)/.test(process.env.PLATFORM_NAME ?? '');

function iosOnly(config) {
  const { android: _android, ...rest } = config;
  const plugins = (rest.plugins ?? []).map((p) => {
    if (!Array.isArray(p) || !p[1]) return p;
    const { android: _a, androidAppId: _id, ...props } = p[1];
    return [p[0], props];
  });
  return { ...rest, platforms: ['ios'], plugins: [...plugins, './plugins/withoutOtherPlatform'] };
}

module.exports = ({ config }) => (forIos() ? iosOnly(config) : config);
