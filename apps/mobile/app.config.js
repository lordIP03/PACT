module.exports = ({ config }) => {
  const apiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  return {
    ...config,
    android: {
      ...config.android,
      ...(apiKey && { config: { googleMaps: { apiKey } } }),
    },
    extra: { ...config.extra, hasAndroidMapsKey: Boolean(apiKey) },
  };
};
