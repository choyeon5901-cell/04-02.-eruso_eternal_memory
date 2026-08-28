import {
  APP_PACKAGE_ANDROID,
  APP_SCHEME,
  detectClientPlatform,
  getAppInstallUrl,
  getInstallPageUrl,
  isErusoNativeApp,
} from "../config/appInstall";

/**
 * 웹 경로 → 앱 딥링크 (eruso://...)
 * @param {string} pathOrUrl 예: /family/invite/abc 또는 전체 URL
 */
export function toAppDeepLink(pathOrUrl = "/") {
  let path = "/";
  try {
    if (/^https?:\/\//i.test(pathOrUrl)) {
      const u = new URL(pathOrUrl);
      path = `${u.pathname || "/"}${u.search || ""}${u.hash || ""}`;
    } else {
      path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
    }
  } catch {
    path = "/";
  }
  return `${APP_SCHEME}://${path.replace(/^\//, "")}`;
}

/**
 * Android Intent — 앱 없으면 browser_fallback_url(설치 페이지)로
 */
export function toAndroidIntentUrl(pathOrUrl, fallbackUrl) {
  const deep = toAppDeepLink(pathOrUrl);
  // eruso://family/invite/x → host/path for intent
  const withoutScheme = deep.replace(/^eruso:\/\//i, "");
  const fb = encodeURIComponent(fallbackUrl || getInstallPageUrl(pathOrUrl));
  return (
    `intent://${withoutScheme}` +
    `#Intent;scheme=${APP_SCHEME};package=${APP_PACKAGE_ANDROID};` +
    `S.browser_fallback_url=${fb};end`
  );
}

/**
 * 앱 실행 시도 → 미설치/실패 시 설치 URL로 이동
 * @returns {"native"|"opened"|"install"|"skipped"}
 */
export function openOrInstallApp(pathOrUrl, options = {}) {
  const {
    forceInstall = false,
    navigateInstall = true,
  } = options;

  if (isErusoNativeApp() && !forceInstall) {
    return "native";
  }

  const platform = detectClientPlatform();
  const installUrl = getAppInstallUrl(platform);
  const returnPath =
    typeof pathOrUrl === "string" && pathOrUrl
      ? pathOrUrl
      : typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/";

  if (forceInstall) {
    if (navigateInstall && typeof window !== "undefined") {
      window.location.href = installUrl.includes("/app/install")
        ? getInstallPageUrl(returnPath)
        : installUrl;
    }
    return "install";
  }

  // 데스크톱: 설치 안내 페이지로
  if (platform === "other") {
    if (navigateInstall && typeof window !== "undefined") {
      window.location.href = getInstallPageUrl(returnPath);
    }
    return "install";
  }

  const fallback = getInstallPageUrl(returnPath);

  if (platform === "android") {
    const intentUrl = toAndroidIntentUrl(returnPath, fallback);
    // Intent가 앱을 못 열면 fallback URL로 이동
    window.location.href = intentUrl;
    return "opened";
  }

  // iOS: 커스텀 스킴 시도 후 타임아웃 시 설치
  const deep = toAppDeepLink(returnPath);
  const start = Date.now();
  let hidden = false;
  const onHide = () => {
    hidden = true;
  };
  document.addEventListener("visibilitychange", onHide);
  window.location.href = deep;
  window.setTimeout(() => {
    document.removeEventListener("visibilitychange", onHide);
    if (hidden || Date.now() - start > 2500) return;
    if (document.visibilityState === "visible") {
      window.location.href = installUrl.includes("apple.com") || installUrl.includes("testflight")
        ? installUrl
        : fallback;
    }
  }, 1600);
  return "opened";
}

/** 모바일 브라우저에서만 앱 미설치 → 설치 유도가 의미 있음 */
export function shouldPromptAppInstall() {
  if (isErusoNativeApp()) return false;
  const p = detectClientPlatform();
  return p === "android" || p === "ios";
}
