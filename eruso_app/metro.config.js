/**
 * metro.config.js — eruso Eternal Memory
 * inlineRequires 비활성화: Hermes에서 Colors 모듈 평가 순서 보장
 */
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: false,
    },
  }),
};

// 스플래시 인트로 mp4 번들
const assetExts = config.resolver.assetExts || [];
if (!assetExts.includes("mp4")) {
  config.resolver.assetExts = [...assetExts, "mp4"];
}

module.exports = config;
