/**
 * 앱 설치·스토어 URL 설정
 * - 스토어 등록 전: APK/직접 다운로드 링크
 * - 등록 후: REACT_APP_ANDROID_STORE_URL / REACT_APP_IOS_STORE_URL 만 채우면 스토어로 이동
 */
const ANDROID_STORE =
  (process.env.REACT_APP_ANDROID_STORE_URL || "").trim();
const IOS_STORE = (process.env.REACT_APP_IOS_STORE_URL || "").trim();
/** 스토어 전 임시 APK·배포 페이지 (예: https://erum2026.co.kr/downloads/eruso.apk) */
const ANDROID_APK =
  (process.env.REACT_APP_ANDROID_APK_URL || "").trim();
const IOS_TESTFLIGHT =
  (process.env.REACT_APP_IOS_TESTFLIGHT_URL || "").trim();

export const APP_PACKAGE_ANDROID = "kr.co.eruso.app";
export const APP_BUNDLE_IOS = "kr.co.eruso.app";
export const APP_SCHEME = "eruso";
export const APP_INSTALL_PATH = "/app/install";

export function getInstallPageUrl(returnPath = "") {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://erum2026.co.kr";
  const q = returnPath
    ? `?return=${encodeURIComponent(returnPath)}`
    : "";
  return `${origin}${APP_INSTALL_PATH}${q}`;
}

/**
 * 플랫폼별 설치(다운로드) URL — 스토어 우선, 없으면 APK/테스트 링크
 */
export function getAppInstallUrl(platform) {
  const p = String(platform || detectClientPlatform()).toLowerCase();
  if (p === "ios") {
    return IOS_STORE || IOS_TESTFLIGHT || getInstallPageUrl();
  }
  if (p === "android") {
    return ANDROID_STORE || ANDROID_APK || getInstallPageUrl();
  }
  return getInstallPageUrl();
}

export function getAppInstallMeta() {
  return {
    androidStoreUrl: ANDROID_STORE || null,
    iosStoreUrl: IOS_STORE || null,
    androidApkUrl: ANDROID_APK || null,
    iosTestflightUrl: IOS_TESTFLIGHT || null,
    packageAndroid: APP_PACKAGE_ANDROID,
    scheme: APP_SCHEME,
    storeReady: Boolean(ANDROID_STORE || IOS_STORE),
  };
}

export function detectClientPlatform() {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

/** Eruso 네이티브 WebView 안인지 */
export function isErusoNativeApp() {
  if (typeof window === "undefined") return false;
  if (window.ReactNativeWebView) return true;
  const ua = String(navigator.userAgent || "");
  // WebAppShell 이 UA에 ErusoApp 을 붙이거나 applicationNameForUserAgent 로 추가
  if (/ErusoApp/i.test(ua)) return true;
  // 커스텀 UA 로 ErusoApp 이 빠진 구 APK 대비: Android WebView 토큰
  if (/;\s*wv\)/i.test(ua) && /erum2026\.co\.kr/i.test(window.location?.hostname || "")) {
    return true;
  }
  return false;
}
