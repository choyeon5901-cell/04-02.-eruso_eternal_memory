/**
 * App.js — 스플래시 + WebView
 * 딥링크(eruso://… / https://erum2026… )는 Linking 해석 후에만 WebView 시작
 * → /login 선로드로 이전 계정 홈에 빠지는 문제 방지
 */
import React, { useCallback, useEffect, useState } from "react";
import { Linking, View, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import SplashScreen from "./src/screens/SplashScreen";
import WebAppShell from "./src/screens/WebAppShell";

function webPathFromDeepLink(url) {
  if (!url || typeof url !== "string") return null;
  try {
    // eruso://family/invite/abc  |  eruso:///family/invite/abc
    if (/^eruso:\/\//i.test(url)) {
      let rest = url.replace(/^eruso:\/\//i, "");
      // Android 일부: eruso://family/invite/x → host=family, path=/invite/x
      try {
        const asUrl = new URL(url);
        if (asUrl.protocol === "eruso:") {
          const host = (asUrl.hostname || "").replace(/^\/+/, "");
          const path = (asUrl.pathname || "").replace(/^\/+/, "");
          const q = asUrl.search || "";
          const h = asUrl.hash || "";
          if (host && path) return `/${host}/${path}${q}${h}`.replace(/\/{2,}/g, "/");
          if (host && !path) return `/${host}${q}${h}`;
        }
      } catch {
        /* fall through */
      }
      rest = rest.replace(/^\/+/, "");
      return `/${rest}`;
    }
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host === "erum2026.co.kr" || host.endsWith(".erum2026.co.kr")) {
      return `${u.pathname || "/"}${u.search || ""}${u.hash || ""}`;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  /** undefined=대기, null=딥링크 없음, string=경로 */
  const [entryPath, setEntryPath] = useState(undefined);
  const [linkResolved, setLinkResolved] = useState(false);
  const onSplashFinish = useCallback(() => setSplashDone(true), []);

  useEffect(() => {
    let live = true;
    const finish = (path) => {
      if (!live) return;
      setEntryPath(path);
      setLinkResolved(true);
    };
    // Linking 지연 시에도 WebView가 영원히 안 뜨지 않게
    const timer = setTimeout(() => finish(null), 800);

    Linking.getInitialURL()
      .then((url) => {
        clearTimeout(timer);
        finish(webPathFromDeepLink(url));
      })
      .catch(() => {
        clearTimeout(timer);
        finish(null);
      });

    const sub = Linking.addEventListener("url", ({ url }) => {
      const path = webPathFromDeepLink(url);
      if (path) {
        setEntryPath(path);
        setLinkResolved(true);
      }
    });

    return () => {
      live = false;
      clearTimeout(timer);
      try {
        sub?.remove?.();
      } catch {
        /* ignore */
      }
    };
  }, []);

  return (
    <View style={S.root}>
      <StatusBar style="light" backgroundColor="#070d18" />
      <View
        style={[S.webLayer, !splashDone && S.webHidden]}
        pointerEvents={splashDone ? "auto" : "none"}
        collapsable={false}
      >
        <WebAppShell
          quietLoading={!splashDone}
          active={splashDone}
          entryPath={entryPath}
          linkResolved={linkResolved}
        />
      </View>
      {!splashDone ? (
        <View style={S.splashLayer} pointerEvents="auto">
          <SplashScreen onFinish={onSplashFinish} />
        </View>
      ) : null}
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#070d18" },
  webLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
    opacity: 1,
  },
  webHidden: {
    opacity: 0.02,
  },
  splashLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    elevation: 20,
  },
});
