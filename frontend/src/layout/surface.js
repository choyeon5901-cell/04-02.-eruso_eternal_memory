/**
 * 레이아웃 표면(surface) — 웹 반응형 vs 앱 반응형 분리
 *
 * 규칙:
 * - `app`  : Eruso 네이티브 WebView 전용. 폰 셸 기준(≈393px). 모니터 폭과 무관.
 * - `web`  : 브라우저(데스크톱·노트북·모바일 브라우저). 뷰포트 폭 티어로만 조절.
 *
 * 금지: 앱 감지와 (max-width: 720px) 를 OR 로 묶어 “좁으면 앱처럼” 처리하지 말 것.
 */
import React, { useEffect, useState } from "react";
import { isErusoNativeApp } from "../config/appInstall";

/** 웹 브레이크포인트 (CSS·JS 공통) */
export const WEB_BP = {
  sm: 768, // 미만: 모바일 브라우저
  md: 1200, // 미만: 태블릿·작은 랩탑 / 이상: 데스크톱
};

/** 앱 셸 — Pixel 5 급 기준 (eruso_app responsive.js 와 동일 철학) */
export const APP_SHELL = {
  baseWidth: 393,
  contentMax: 430,
  pagePadX: 16,
  pagePadTop: 72,
  pagePadBottom: 24,
  cardPad: 18,
  title: 18,
  price: 20,
  body: 13,
  gap: 12,
  hero: 20,
  gridMin: 280,
};

/** 웹 티어별 토큰 — 모니터마다 들쭉날쭉한 clamp 대신 티어 표준 */
export const WEB_TOKENS = {
  sm: {
    contentMax: 560,
    pagePadX: 16,
    pagePadTop: 80,
    pagePadBottom: 32,
    cardPad: 20,
    title: 20,
    price: 22,
    body: 14,
    hero: 26,
    gap: 16,
    gridMin: 260,
  },
  md: {
    contentMax: 960,
    pagePadX: 28,
    pagePadTop: 96,
    pagePadBottom: 48,
    cardPad: 28,
    title: 20,
    price: 22,
    body: 14,
    hero: 30,
    gap: 20,
    gridMin: 280,
  },
  lg: {
    contentMax: 1120,
    pagePadX: 32,
    pagePadTop: 104,
    pagePadBottom: 56,
    cardPad: 32,
    title: 22,
    price: 24,
    body: 14,
    hero: 34,
    gap: 24,
    gridMin: 300,
  },
};

export function detectLayoutSurface() {
  if (typeof window === "undefined") return "web";
  return isErusoNativeApp() ? "app" : "web";
}

export function detectWebTier(width) {
  const w = Number(width) || 1200;
  if (w < WEB_BP.sm) return "sm";
  if (w < WEB_BP.md) return "md";
  return "lg";
}

export function tokensFor(surface, webTier = "lg") {
  if (surface === "app") {
    return { ...APP_SHELL, surface: "app", webTier: null };
  }
  const t = WEB_TOKENS[webTier] || WEB_TOKENS.lg;
  return { ...t, surface: "web", webTier };
}

/**
 * @returns {{
 *   surface: 'app'|'web',
 *   isApp: boolean,
 *   isWeb: boolean,
 *   webTier: 'sm'|'md'|'lg'|null,
 *   tokens: object,
 *   compactFeatures: boolean,
 * }}
 */
export function useLayoutSurface() {
  const [state, setState] = useState(() => {
    const surface = detectLayoutSurface();
    const w = typeof window !== "undefined" ? window.innerWidth : 1200;
    const webTier = surface === "web" ? detectWebTier(w) : null;
    return {
      surface,
      webTier,
      tokens: tokensFor(surface, webTier || "lg"),
    };
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const sync = () => {
      const surface = detectLayoutSurface();
      const webTier = surface === "web" ? detectWebTier(window.innerWidth) : null;
      setState({
        surface,
        webTier,
        tokens: tokensFor(surface, webTier || "lg"),
      });
      try {
        document.documentElement.dataset.layoutSurface = surface;
        if (webTier) document.documentElement.dataset.webTier = webTier;
        else delete document.documentElement.dataset.webTier;
      } catch {
        /* ignore */
      }
    };

    sync();
    window.addEventListener("resize", sync, { passive: true });
    const mqSm = window.matchMedia(`(max-width: ${WEB_BP.sm - 1}px)`);
    const mqMd = window.matchMedia(`(max-width: ${WEB_BP.md - 1}px)`);
    mqSm.addEventListener?.("change", sync);
    mqMd.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("resize", sync);
      mqSm.removeEventListener?.("change", sync);
      mqMd.removeEventListener?.("change", sync);
    };
  }, []);

  const isApp = state.surface === "app";
  return {
    surface: state.surface,
    isApp,
    isWeb: !isApp,
    webTier: state.webTier,
    tokens: state.tokens,
    // 앱만 혜택 접기. 웹 좁은 폭은 웹-sm 토큰으로 조절(앱 UI 흉내 금지)
    compactFeatures: isApp,
  };
}
