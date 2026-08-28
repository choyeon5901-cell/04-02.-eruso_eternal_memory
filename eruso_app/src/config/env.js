/**
 * src/config/env.js
 * Expo extra / 환경 설정 — 소셜·웹 URL
 * app.json expo.extra 또는 EAS secrets로 주입
 */
import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra || Constants.manifest?.extra || {};

export const APP_SCHEME = "eruso";

export const OAuth = {
  kakaoRestApiKey: extra.kakaoRestApiKey || "50e7216fc2ffc834343bfaf5228b8a22",
  naverClientId:   extra.naverClientId   || "",
  googleClientId:  extra.googleClientId  || "",
};

export const WebUrls = {
  base:         extra.webBaseUrl         || "https://erum2026.co.kr",
  pricing:      extra.webPricingUrl      || "https://erum2026.co.kr/pricing",
  points:       extra.webPointsUrl       || "https://erum2026.co.kr/points",
  terms:        extra.webTermsUrl        || "https://erum2026.co.kr/help/terms",
  privacy:      extra.webPrivacyUrl      || "https://erum2026.co.kr/help/privacy",
  support:      extra.webSupportUrl      || "https://erum2026.co.kr/consultation",
  displayGuide: extra.webDisplayGuideUrl || "https://erum2026.co.kr/guide/display",
  paySubscription: extra.webPaySubUrl    || "https://erum2026.co.kr/payment/subscription",
  payPoints:       extra.webPayPointsUrl || "https://erum2026.co.kr/payment/points",
};

export default { APP_SCHEME, OAuth, WebUrls };
