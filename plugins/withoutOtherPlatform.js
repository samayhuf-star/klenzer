/** Must stay last: other plugins add permissions to `config.android` even in an iPhone build, and the result is embedded in the app. */
module.exports = (config) => {
  delete config.android;
  if (config.mods) delete config.mods.android;
  return config;
};
