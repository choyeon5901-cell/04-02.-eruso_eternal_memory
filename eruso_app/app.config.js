const { withAndroidManifest } = require("@expo/config-plugins");

const withCleartextTraffic = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const app = manifest.manifest.application[0];
    
    // usesCleartextTraffic 강제 설정
    if (!app.$) app.$ = {};
    app.$["android:usesCleartextTraffic"] = "true";
    
    return config;
  });
};

module.exports = ({ config }) => {
  return withCleartextTraffic({
    ...config,
    android: {
      ...config.android,
      usesCleartextTraffic: true,
    },
  });
};
