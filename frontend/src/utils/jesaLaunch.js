/**
 * 제사당 SSO 입장 (실이용 · 상차림)
 */
import API from "../api";
import { getCurrentUser, loginUser } from "../auth";
import { API_BASE_URL } from "../config";
import { isErusoNativeApp } from "../config/appInstall";
import { openInNewTab, safeWindowOpen } from "./safeWindowOpen";

const SSO_TIMEOUT_MS = 15000;

export function resolveJesaSession() {
  const userSession = getCurrentUser({ context: "user" });
  const adminSession = getCurrentUser({ context: "admin" });
  if (userSession?.access_token) return { user: userSession, context: "user" };
  if (adminSession?.access_token) return { user: adminSession, context: "admin" };
  if (userSession) return { user: userSession, context: "user" };
  if (adminSession) return { user: adminSession, context: "admin" };
  return null;
}

/**
 * 앱·모바일은 about:blank 팝업 후 SSO 대기하면
 * 「상차림으로 이동 중…」에 영구 고착되는 경우가 많음 → 같은 창 이동.
 */
function preferSameWindowLaunch() {
  if (isErusoNativeApp()) return true;
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
  if (/;\s*wv\)/i.test(ua)) return true;
  try {
    if (window.matchMedia("(max-width: 900px)").matches) return true;
  } catch {
    /* ignore */
  }
  return false;
}

async function refreshAccessToken(user, context) {
  if (!user?.refresh_token) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: user.refresh_token }),
      signal: AbortSignal.timeout?.(SSO_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    loginUser(
      {
        ...user,
        access_token: data.access_token,
        refresh_token: data.refresh_token || user.refresh_token,
      },
      { context }
    );
    return data.access_token;
  } catch {
    return null;
  }
}

function writeJesaLoadingPage(popup) {
  if (!popup || popup === window) return;
  try {
    popup.document.open();
    popup.document.write(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" /><title>제사당 입장 중</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
font-family:'Noto Sans KR',sans-serif;background:#F5EFE0;color:#1A1613}
.spinner{width:36px;height:36px;border:3px solid rgba(168,50,50,.2);
border-top-color:#A83232;border-radius: 50%;margin:0 auto 16px;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
</style></head><body><div style="text-align:center;padding:32px">
<div class="spinner"></div><p>상차림으로 이동 중…</p></div></body></html>`);
    popup.document.close();
  } catch {
    /* ignore */
  }
}

function writeJesaErrorPage(popup, message) {
  if (!popup || popup === window) return;
  const msg = String(message || "입장에 실패했습니다. 이 창을 닫고 다시 시도해 주세요.");
  try {
    popup.document.open();
    popup.document.write(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" /><title>제사당 입장 실패</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
font-family:'Noto Sans KR',sans-serif;background:#F5EFE0;color:#1A1613;padding:24px;box-sizing:border-box}
p{line-height:1.6;max-width:280px}
button{margin-top:16px;padding:10px 18px;border:none;border-radius: 2px;background:#5C4330;color:#FBF7ED;font-weight:700;cursor:pointer}
</style></head><body><div style="text-align:center">
<p>${msg.replace(/</g, "&lt;")}</p>
<button type="button" onclick="window.close()">창 닫기</button>
</div></body></html>`);
    popup.document.close();
  } catch {
    /* ignore */
  }
}

function closePopup(popup) {
  if (!isUsablePopup(popup)) return;
  try {
    popup.close();
  } catch {
    /* ignore */
  }
}

function isUsablePopup(popup) {
  if (!popup || popup === window) return false;
  try {
    if (popup.closed) return false;
  } catch {
    /* cross-origin after navigate — still ok */
  }
  return true;
}

/**
 * @param {{ url: string, serviceType: 'general'|'premium', title?: string }} opts
 * @returns {Promise<{ ok: true } | { ok: false, reason: string, launchUrl?: string, title?: string, needLogin?: boolean }>}
 */
export async function launchPaidJesa({ url, serviceType, title }) {
  if (!url) {
    return { ok: false, reason: "제사당 URL이 없습니다." };
  }

  const session = resolveJesaSession();
  if (!session?.user) {
    return { ok: false, reason: "login_required", needLogin: true };
  }

  const sameWindow = preferSameWindowLaunch();

  // 데스크톱만: 동기 open 후 로딩. 앱·모바일은 SSO 끝날 때까지 서비스선택 화면 유지
  let popup = null;
  if (!sameWindow) {
    popup = safeWindowOpen("about:blank", "_blank");
    if (isUsablePopup(popup)) writeJesaLoadingPage(popup);
  }

  let accessToken = session.user.access_token;
  if (!accessToken) {
    accessToken = await refreshAccessToken(session.user, session.context);
  }
  if (!accessToken) {
    closePopup(popup);
    return { ok: false, reason: "login_required", needLogin: true };
  }

  const loginId =
    session.user.login_id || session.user.loginId || session.user.email || "";
  const svc = serviceType === "premium" ? "premium" : "general";

  const requestSsoToken = async (token) => {
    const roomId =
      session.user.default_room_id || session.user.defaultRoomId || null;
    const res = await API.post(
      "/auth/jesa-sso-token",
      {
        service_type: svc,
        trial: false,
        ...(roomId ? { room_id: Number(roomId) } : {}),
      },
      {
        headers: { Authorization: `Bearer ${token}` },
        skipAuthRedirect: true,
        timeout: SSO_TIMEOUT_MS,
      }
    );
    return res.data?.token || null;
  };

  let ssoToken = null;
  let lastErr = null;
  try {
    ssoToken = await requestSsoToken(accessToken);
    if (!ssoToken) throw new Error("empty_sso_token");
  } catch (err) {
    lastErr = err;
    let status = err.response?.status;
    if (status === 401) {
      const refreshed = await refreshAccessToken(session.user, session.context);
      if (refreshed) {
        try {
          ssoToken = await requestSsoToken(refreshed);
          if (!ssoToken) throw new Error("empty_sso_token");
          lastErr = null;
        } catch (retryErr) {
          lastErr = retryErr;
          status = retryErr.response?.status;
        }
      }
    }
    if (!ssoToken) {
      const detail = lastErr?.response?.data?.detail;
      const code = typeof detail === "object" ? detail?.code : null;
      const msg =
        typeof detail === "object"
          ? detail?.message
          : typeof detail === "string"
          ? detail
          : null;
      const timedOut =
        lastErr?.code === "ECONNABORTED" ||
        lastErr?.name === "AbortError" ||
        /timeout/i.test(String(lastErr?.message || ""));
      const failMsg =
        msg ||
        (timedOut
          ? "입장 준비 시간이 초과되었습니다. 창을 닫고 다시 시도해 주세요."
          : "상차림 입장을 준비하지 못했습니다. 창을 닫고 다시 시도해 주세요.");
      if (isUsablePopup(popup)) {
        writeJesaErrorPage(popup, failMsg);
      } else {
        closePopup(popup);
      }
      return {
        ok: false,
        reason: status === 401 ? "login_required" : (code || (timedOut ? "sso_timeout" : "sso_failed")),
        message: msg || undefined,
        needLogin: status === 401,
      };
    }
  }

  const dest =
    `${url.replace(/\/$/, "")}/auto-login` +
    `?token=${encodeURIComponent(ssoToken)}` +
    `&lid=${encodeURIComponent(loginId)}` +
    `&svc=${encodeURIComponent(svc)}` +
    `&paid=1` +
    `&dest=sangcharim` +
    `&return=${encodeURIComponent(
      `${window.location.origin}/service-select?svc=${encodeURIComponent(svc)}`
    )}`;

  // 앱·모바일: 같은 WebView/탭에서 제사당으로 이동 (뒤로가기로 복귀)
  if (sameWindow) {
    try {
      window.location.assign(dest);
      return { ok: true, inApp: isErusoNativeApp() };
    } catch {
      return {
        ok: false,
        reason: "popup_blocked",
        launchUrl: dest,
        title: title || "제사당 상차림",
      };
    }
  }

  if (isUsablePopup(popup)) {
    try {
      popup.location.href = dest;
      return { ok: true };
    } catch {
      /* fall through — 현재 창은 유지하고 수동 링크 제공 */
    }
  }

  // 팝업 실패 시 현재 탭을 절대 이동시키지 않음 (웹 데스크톱)
  if (openInNewTab(dest)) {
    return { ok: true };
  }

  return {
    ok: false,
    reason: "popup_blocked",
    launchUrl: dest,
    title: title || "제사당 상차림",
  };
}
