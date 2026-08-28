// frontend/src/config.js
// API: 가능하면 same-origin `/api` (nginx·setupProxy) — LTE/5G에서 api.* 교차도메인 실패 완화
// 폴백: https://api.erum2026.co.kr/api

const ENV_API_BASE_URL = (
  process.env.REACT_APP_API_BASE_URL
  || "https://api.erum2026.co.kr/api"
).trim();

const ENV_BACKEND_ORIGIN = (
  process.env.REACT_APP_BACKEND_ORIGIN
  || "https://api.erum2026.co.kr"
).replace(/\/$/, "");

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "backend"]);

/** 웹앱 호스트 — nginx가 /api·/uploads 프록시 */
const SAME_ORIGIN_API_HOSTS = new Set([
  "erum2026.co.kr",
  "www.erum2026.co.kr",
  "123.215.44.172",
]);

function isPrivateOrLocalHostname(hostname) {
  if (!hostname) return true;
  const h = String(hostname).toLowerCase();
  if (LOCAL_HOSTS.has(h)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  return false;
}

function isNativeAppOrigin() {
  if (typeof window === "undefined") return false;
  const proto = window.location.protocol || "";
  return proto === "capacitor:" || proto === "ionic:" || proto === "file:";
}

/**
 * 런타임 API base.
 * - Capacitor/앱: 절대 URL (로컬 /api 프록시 없음)
 * - erum2026 / LAN / localhost: same-origin `/api` (페이지가 열린 호스트로만 통신 → 모바일 데이터 안정)
 * - env가 이미 `/api`면 그대로
 */
export function resolveApiBaseUrl() {
  const env = ENV_API_BASE_URL || "/api";
  if (env.startsWith("/")) return env;

  if (typeof window === "undefined") return env;

  if (isNativeAppOrigin()) {
    return env.startsWith("http") ? env : "https://api.erum2026.co.kr/api";
  }

  const host = window.location.hostname;
  if (
    SAME_ORIGIN_API_HOSTS.has(host)
    || isPrivateOrLocalHostname(host)
  ) {
    return "/api";
  }

  return env;
}

export const API_BASE_URL = resolveApiBaseUrl();

function resolveBackendOrigin() {
  if (typeof window !== "undefined" && !isNativeAppOrigin()) {
    const host = window.location.hostname;
    if (SAME_ORIGIN_API_HOSTS.has(host) || isPrivateOrLocalHostname(host)) {
      return window.location.origin;
    }
  }
  return ENV_BACKEND_ORIGIN;
}

const BACKEND_ORIGIN = resolveBackendOrigin();

function isRelativeApiBase() {
  const base = String(API_BASE_URL || "").trim();
  return !base || base.startsWith("/");
}

/**
 * DB/API에 저장된 경로·URL을 브라우저에서 열 수 있는 주소로 변환.
 * - same-origin `/api` 모드: `/uploads/...` 상대 경로 (LTE·LAN OK)
 * - 절대 API 모드: BACKEND_ORIGIN
 * - localhost/127.0.0.1 절대 URL은 상대 경로로 바꿔 폰에서 깨지지 않게 함
 */
export function getBackendAssetUrl(path) {
  if (!path) return "";

  let raw = String(path).trim().replace(/\\/g, "/");
  if (!raw) return "";

  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      if (LOCAL_HOSTS.has(u.hostname) || (isRelativeApiBase() && /(?:^|\.)erum2026\.co\.kr$/i.test(u.hostname))) {
        raw = `${u.pathname}${u.search || ""}`;
      } else {
        return raw;
      }
    } catch {
      return raw;
    }
  }

  const normalized = raw.startsWith("/") ? raw : `/${raw}`;

  if (isRelativeApiBase()) {
    return normalized;
  }

  return `${BACKEND_ORIGIN}${normalized}`;
}

export function getPublicAssetUrl(assetUrl) {
  return getBackendAssetUrl(assetUrl);
}
