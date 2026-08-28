/**
 * Elevisor 동시접속 presence
 * - 로그인: user:{userId}
 * - 게스트: guest:{uuid} (localStorage 유지)
 * - 로그인되면 같은 브라우저의 guestId 는 즉시 집계에서 제외
 * - 30초 heartbeat → setupProxy 가 http-clients.json 에 기록
 */
import { getCurrentUser } from "./auth";

const GUEST_KEY = "elevisor_guest_id";
const PING_PATH = "/__elevisor/ping";
const INTERVAL_MS = 30_000;

function randomId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getGuestId() {
  try {
    let id = localStorage.getItem(GUEST_KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(GUEST_KEY, id);
    }
    return id;
  } catch {
    return randomId();
  }
}

/**
 * @returns {{ id: string, kind: 'user'|'guest', retireGuestId?: string }}
 */
export function getPresenceClient() {
  const user =
    getCurrentUser({ context: "user", allowAdminFallback: false }) ||
    getCurrentUser({ context: "admin", allowAdminFallback: false }) ||
    getCurrentUser();
  const uid = user?.id || user?.user_id || user?.userId;
  if (uid !== undefined && uid !== null && String(uid).trim() !== "") {
    let retireGuestId;
    try {
      const gid = localStorage.getItem(GUEST_KEY);
      if (gid) retireGuestId = `guest:${gid}`;
    } catch {
      /* ignore */
    }
    return { id: `user:${String(uid)}`, kind: "user", retireGuestId };
  }
  return { id: `guest:${getGuestId()}`, kind: "guest" };
}

/** SPA 현재 위치 — 경로+쿼리 (최대 200자) */
export function getPresenceUrl() {
  try {
    const path = `${window.location.pathname || "/"}${window.location.search || ""}`;
    const host = window.location.host || "";
    const full = host ? `${window.location.protocol}//${host}${path}` : path;
    return full.slice(0, 200);
  } catch {
    return "/";
  }
}

export async function sendPresencePing() {
  const { id, kind, retireGuestId } = getPresenceClient();
  const url = getPresenceUrl();
  try {
    const q = new URLSearchParams({ clientId: id, kind, url });
    if (retireGuestId) q.set("retire", retireGuestId);
    await fetch(`${PING_PATH}?${q.toString()}`, {
      method: "GET",
      headers: {
        "X-Elevisor-Client-Id": id,
        "X-Elevisor-Client-Kind": kind,
        "X-Elevisor-Url": url,
      },
      cache: "no-store",
      keepalive: true,
    });
  } catch {
    /* offline / proxy 미기동 무시 */
  }
  return { id, kind, url };
}

/**
 * App 마운트 시 호출. heartbeat + 탭 활성화·라우트 변경 시 즉시 ping.
 * @returns {() => void} cleanup
 */
export function startElevisorPresence() {
  sendPresencePing();
  const timer = setInterval(sendPresencePing, INTERVAL_MS);

  const onVis = () => {
    if (document.visibilityState === "visible") sendPresencePing();
  };
  const onFocus = () => sendPresencePing();
  const onRoute = () => sendPresencePing();

  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("focus", onFocus);
  window.addEventListener("popstate", onRoute);

  const wrapHistory = (type) => {
    const hist = window.history;
    const orig = hist[type];
    if (typeof orig !== "function") return () => {};
    hist[type] = function patchedHistory(...args) {
      const ret = orig.apply(this, args);
      // pushState/replaceState 직후 URL 반영
      setTimeout(sendPresencePing, 0);
      return ret;
    };
    return () => {
      hist[type] = orig;
    };
  };
  const restorePush = wrapHistory("pushState");
  const restoreReplace = wrapHistory("replaceState");

  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("popstate", onRoute);
    restorePush();
    restoreReplace();
  };
}
