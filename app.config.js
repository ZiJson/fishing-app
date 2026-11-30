/** @type {import('expo/config').ConfigContext} */
module.exports = ({ config }) => {
  // Prefer non-public XAI_API_KEY (loaded into app.config via Expo .env),
  // fall back to EXPO_PUBLIC_ for convenience. Both end up in the JS bundle
  // for this MVP — production should proxy the key server-side.
  const xaiApiKey =
    process.env.XAI_API_KEY ?? process.env.EXPO_PUBLIC_XAI_API_KEY ?? "";

  return {
    ...config,
    extra: {
      ...(config.extra ?? {}),
      xaiApiKey,
    },
  };
};
