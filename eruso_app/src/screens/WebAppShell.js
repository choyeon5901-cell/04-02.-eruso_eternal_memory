/**
 * WebAppShell — erum2026.co.kr WebView
 * 딥링크 해석 완료 전에는 WebView를 만들지 않음 (/login 선로드·이전 계정 홈 진입 방지)
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Platform,
  StatusBar,
  Text,
  TouchableOpacity,
  Share,
} from "react-native";
import { WebView } from "react-native-webview";

const WEB_ORIGIN = "https://erum2026.co.kr";
const START_URL = `${WEB_ORIGIN}/login`;

// ErusoApp 토큰 필수 — 웹 isErusoNativeApp() 가 팝업 대신 같은 WebView 이동을 씀
const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 ErusoApp/1.0";
const IOS_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 ErusoApp/1.0";

const LOADING_FAILSAFE_MS = 3500;

function isAllowedHost(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    return (
      h === "erum2026.co.kr" ||
      h.endsWith(".erum2026.co.kr") ||
      h === "api.erum2026.co.kr"
    );
  } catch {
    return false;
  }
}

function uriForEntry(entryPath) {
  if (entryPath && typeof entryPath === "string" && entryPath.startsWith("/")) {
    return `${WEB_ORIGIN}${entryPath}`;
  }
  return START_URL;
}

export default function WebAppShell({
  quietLoading = false,
  active = true,
  entryPath = null,
  linkResolved = true,
}) {
  const ref = useRef(null);
  const [loading, setLoading] = useState(true);
  const [booted, setBooted] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [error, setError] = useState(null);
  const [webKey, setWebKey] = useState(0);
  const [sourceUri, setSourceUri] = useState(null);
  const failsafeRef = useRef(null);
  const reloadedOnActiveRef = useRef(false);
  const lastEntryRef = useRef(null);

  const clearLoading = useCallback(() => {
    setBooted(true);
    setLoading(false);
    if (failsafeRef.current) {
      clearTimeout(failsafeRef.current);
      failsafeRef.current = null;
    }
  }, []);

  const armFailsafe = useCallback(() => {
    if (failsafeRef.current) clearTimeout(failsafeRef.current);
    failsafeRef.current = setTimeout(() => {
      setLoading(false);
      setBooted(true);
    }, LOADING_FAILSAFE_MS);
  }, []);

  // Linking 해석 후 최초 source 결정 — 초대 경로는 /login 을 거치지 않음
  useEffect(() => {
    if (!linkResolved) return;
    const next = uriForEntry(entryPath);
    setSourceUri(next);
    lastEntryRef.current = entryPath || null;
    setWebKey((k) => k + 1);
    setBooted(false);
    setLoading(true);
    armFailsafe();
    // 최초 1회만: entryPath 이후 변경은 아래 effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkResolved]);

  // 앱 실행 중 추가 딥링크 → WebView 통째 교체 (inject 후 /login 잔상 방지)
  useEffect(() => {
    if (!linkResolved || !sourceUri) return;
    if (!entryPath) return;
    if (lastEntryRef.current === entryPath) return;
    lastEntryRef.current = entryPath;
    const next = uriForEntry(entryPath);
    setSourceUri(next);
    setWebKey((k) => k + 1);
    setBooted(false);
    setLoading(true);
    reloadedOnActiveRef.current = true;
    armFailsafe();
  }, [entryPath, linkResolved, sourceUri, armFailsafe]);

  useEffect(() => {
    if (!quietLoading) armFailsafe();
    return () => {
      if (failsafeRef.current) clearTimeout(failsafeRef.current);
    };
  }, [quietLoading, armFailsafe, webKey]);

  useEffect(() => {
    if (!active || quietLoading) return undefined;
    if (booted) return undefined;
    if (reloadedOnActiveRef.current) return undefined;
    if (entryPath) {
      reloadedOnActiveRef.current = true;
      return undefined;
    }
    reloadedOnActiveRef.current = true;
    const t = setTimeout(() => {
      try {
        ref.current?.reload?.();
      } catch {
        setWebKey((k) => k + 1);
      }
      armFailsafe();
    }, 120);
    return () => clearTimeout(t);
  }, [active, quietLoading, booted, armFailsafe, entryPath]);

  const onAndroidBack = useCallback(() => {
    if (!canGoBack || !ref.current) return false;
    ref.current.injectJavaScript(`
      (function () {
        try {
          var path = (location.pathname || "");
          if (path === "/login" || path === "/") {
            var keys = Object.keys(localStorage || {});
            var hasUser = keys.some(function (k) {
              return k.indexOf("eruso") !== -1 || k.indexOf("token") !== -1 || k.indexOf("user") !== -1;
            });
            if (hasUser && window.history.length > 1) {
              window.history.go(-1);
              return true;
            }
          }
          if (window.history.length > 1) {
            window.history.back();
            return true;
          }
        } catch (e) {}
        true;
      })();
    `);
    return true;
  }, [canGoBack]);

  const onWebMessage = useCallback(async (event) => {
    const raw = event?.nativeEvent?.data;
    if (!raw || typeof raw !== "string") return;
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (!data || data.type !== "ERUSO_COPY") return;
    const text = String(data.text || "").trim();
    if (!text) return;
    try {
      await Share.share(
        Platform.OS === "ios"
          ? { url: text.startsWith("http") ? text : undefined, message: text }
          : { message: text, title: "이루소 초대 링크" }
      );
    } catch {
      /* 사용자 취소 */
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", onAndroidBack);
    return () => sub.remove();
  }, [onAndroidBack]);

  const topPad = Platform.OS === "android" ? StatusBar.currentHeight || 0 : 44;
  const showBootOverlay = (loading || !linkResolved || !sourceUri) && !quietLoading && !booted;
  const loadingLabel = entryPath
    ? "초대 화면으로 이동 중…"
    : "로그인 화면으로 이동 중…";

  if (error) {
    return (
      <View style={[S.root, S.center, { paddingTop: topPad }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#F7F4EE" />
        <Text style={S.errTitle}>연결에 실패했습니다</Text>
        <Text style={S.errBody}>
          {"네트워크를 확인한 뒤\n다시 시도해 주세요."}
        </Text>
        <TouchableOpacity
          style={S.retryBtn}
          onPress={() => {
            setError(null);
            setBooted(false);
            reloadedOnActiveRef.current = false;
            setLoading(true);
            setWebKey((k) => k + 1);
            armFailsafe();
          }}
        >
          <Text style={S.retryText}>다시 시도</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[S.root, { paddingTop: topPad }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F4EE" />
      {showBootOverlay ? (
        <View style={S.loading} pointerEvents="none">
          <ActivityIndicator size="large" color="#C7A65B" />
          <Text style={S.loadingText}>{loadingLabel}</Text>
        </View>
      ) : null}
      {linkResolved && sourceUri ? (
        <WebView
          key={webKey}
          ref={ref}
          source={{ uri: sourceUri }}
          style={S.webview}
          applicationNameForUserAgent="ErusoApp"
          userAgent={Platform.OS === "ios" ? IOS_UA : ANDROID_UA}
          onLoadStart={() => {
            if (!booted) setLoading(true);
          }}
          onLoadProgress={({ nativeEvent }) => {
            if (nativeEvent.progress >= 0.85) clearLoading();
          }}
          onLoad={() => clearLoading()}
          onLoadEnd={() => clearLoading()}
          onError={() => {
            clearLoading();
            setError(true);
          }}
          onHttpError={(e) => {
            const code = e?.nativeEvent?.statusCode;
            if (code >= 400) {
              clearLoading();
              setError(true);
            }
          }}
          onNavigationStateChange={(nav) => {
            setCanGoBack(!!nav.canGoBack);
            if (nav.loading === false) clearLoading();
          }}
          onShouldStartLoadWithRequest={(req) => {
            const url = req.url || "";
            if (url.startsWith("about:") || url.startsWith("blob:")) return true;
            if (isAllowedHost(url)) return true;
            if (/^https?:\/\//i.test(url)) {
              try {
                const h = new URL(url).hostname;
                if (
                  h.includes("kakao.com") ||
                  h.includes("naver.com") ||
                  h.includes("google.com") ||
                  h.includes("apple.com")
                ) {
                  return true;
                }
              } catch {
                /* ignore */
              }
            }
            return false;
          }}
          onMessage={onWebMessage}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          allowsBackForwardNavigationGestures
          setSupportMultipleWindows={false}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          originWhitelist={["*"]}
          cacheEnabled
          androidLayerType="hardware"
          startInLoadingState={false}
          mixedContentMode="always"
        />
      ) : null}
    </View>
  );
}

const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#F7F4EE",
  },
  webview: {
    flex: 1,
    backgroundColor: "#F7F4EE",
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    backgroundColor: "#F7F4EE",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  loadingText: {
    color: "rgba(31,53,86,0.7)",
    fontSize: 14,
    letterSpacing: -0.1,
    lineHeight: 20,
    textAlign: "center",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  errTitle: {
    color: "#1F3556",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
    lineHeight: 26,
    textAlign: "center",
    marginBottom: 10,
  },
  errBody: {
    color: "rgba(31,53,86,0.65)",
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 20,
  },
  retryBtn: {
    backgroundColor: "#C7A65B",
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 2,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 140,
  },
  retryText: {
    color: "#0a1628",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 0.2,
  },
});
