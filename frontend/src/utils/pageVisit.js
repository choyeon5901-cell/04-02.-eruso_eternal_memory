/**
 * 외부 URL 접속 기록 (홈페이지·사용자 페이지·공개 추모관)
 * - fetch (인증 헤더 없음)
 * - 동일 접속자 + 동일 URL: 1시간 이내 재접속은 미집계 (서버 기준)
 * - 클라이언트는 1시간 윈도우를 로컬에도 맞춰 불필요 요청 줄임
 */
import { API_BASE_URL } from "../config";

const VISITOR_KEY = "eruso_visitor_key";
const LAST_HIT_PREFIX = "eruso_visit_hit:";
const WINDOW_MS = 60 * 60 * 1000; // 1시간

function randomKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function getVisitorKey() {
  try {
    let key = localStorage.getItem(VISITOR_KEY);
    if (!key || key.length < 8) {
      key = randomKey();
      localStorage.setItem(VISITOR_KEY, key);
    }
    return key;
  } catch {
    return randomKey();
  }
}

function resolvePageKind(pathname) {
  const p = pathname || "/";
  if (/^\/memorial\/\d+\/view\/?$/.test(p)) return "memorial";
  return "user";
}

function resolveRoomId(pathname) {
  const m = (pathname || "").match(/^\/memorial\/(\d+)/);
  return m ? Number(m[1]) : null;
}

/** StrictMode 이중 호출(1.5초) + 동일 URL 1시간 로컬 스킵 */
const _burstSent = new Map();

function shouldSkipClient(pathKey) {
  const now = Date.now();
  const burst = _burstSent.get(pathKey) || 0;
  if (now - burst < 1500) return true;
  _burstSent.set(pathKey, now);

  try {
    const raw = localStorage.getItem(LAST_HIT_PREFIX + pathKey);
    const prev = raw ? Number(raw) : 0;
    if (prev && now - prev < WINDOW_MS) return true;
  } catch {
    /* ignore */
  }
  return false;
}

function markClientHit(pathKey) {
  try {
    localStorage.setItem(LAST_HIT_PREFIX + pathKey, String(Date.now()));
  } catch {
    /* ignore */
  }
}

function detectChannel() {
  try {
    const ua = typeof navigator !== "undefined" ? String(navigator.userAgent || "") : "";
    if (/ErusoApp/i.test(ua) || (typeof window !== "undefined" && window.ReactNativeWebView)) {
      return "app";
    }
    if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) return "mobile";
  } catch {
    /* ignore */
  }
  return "pc";
}

function currentReferrer() {
  try {
    return typeof document !== "undefined" ? String(document.referrer || "") : "";
  } catch {
    return "";
  }
}

/**
 * @param {{ path?: string, pageKind?: 'homepage'|'user'|'memorial', roomId?: number|null }} opts
 */
export async function trackPageVisit(opts = {}) {
  const path = opts.path || (typeof window !== "undefined" ? window.location.pathname : "/");
  if (!path || path.startsWith("/admin") || path.startsWith("/consultations") || path.startsWith("/api")) {
    return { ok: false, skipped: true };
  }

  const pageKind = opts.pageKind || resolvePageKind(path);
  const roomId = opts.roomId != null ? opts.roomId : resolveRoomId(path);
  const pathKey = `${pageKind}|${path}`;
  if (shouldSkipClient(pathKey)) {
    return { ok: true, counted: false, deduped: true, window_hours: 1 };
  }

  const base = String(API_BASE_URL || "/api").replace(/\/$/, "");
  const url = `${base}/public/page-visit`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify({
        path,
        page_kind: pageKind,
        visitor_key: getVisitorKey(),
        room_id: roomId || undefined,
        referrer: currentReferrer() || undefined,
        channel: detectChannel(),
      }),
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const data = await res.json();
    // 서버가 집계했거나(또는 이미 1시간 내 집계됨) 로컬 윈도우 갱신
    if (data?.ok) {
      markClientHit(pathKey);
    }
    return data;
  } catch (err) {
    return { ok: false, error: err?.message };
  }
}
