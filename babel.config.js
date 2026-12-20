module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      // Zustand's ESM middleware uses import.meta, which is a syntax error in
      // the classic script Metro emits for web.
      ['babel-preset-expo', { web: { unstable_transformImportMeta: true } }],
    ],
  };
};
