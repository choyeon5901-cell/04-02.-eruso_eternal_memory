/**
 * 안전하게 새 창/탭을 연다.
 * 팝업 차단·모바일 인앱브라우저에서 window.open 이 현재 창을 반환하면
 * document.write / location 변경으로 현재 SPA가 사라지는 문제를 막는다.
 *
 * @returns {Window|null} 사용 가능한 새 창, 실패 시 null
 */
import { isErusoNativeApp } from "../config/appInstall";

export function safeWindowOpen(url = "about:blank", target = "_blank", features = "") {
  // Eruso 앱 WebView: window.open(about:blank) 가 현재 화면을 비워 백색화면이 됨
  if (isErusoNativeApp()) return null;

  const href = !url || url === "" ? "about:blank" : url;
  // 빈 target / 고정 named window 는 현재 창 재사용·하이재킹 위험이 큼 → _blank 강제
  const name = !target || target === "" ? "_blank" : target;
  let win = null;
  try {
    win = window.open(href, name, features || undefined);
  } catch {
    return null;
  }
  if (!win) return null;
  // 차단/폴백으로 현재 창이 반환된 경우 — 절대 건드리지 않음
  if (win === window) return null;
  try {
    if (win.closed) return null;
  } catch {
    /* cross-origin 이후: 새 창으로 간주 */
  }
  return win;
}

/**
 * 외부/내부 URL을 새 탭으로 연다.
 * 앱 WebView 안에서는 같은 WebView 로 이동 (멀티윈도우 미지원).
 *
 * @returns {boolean} 열기 시도 성공 여부
 */
export function openInNewTab(url) {
  if (!url) return false;

  if (isErusoNativeApp()) {
    try {
      window.location.assign(url);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("noopener", "noopener");
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    /* fall through */
  }

  const win = safeWindowOpen(url, "_blank");
  if (win) {
    try { win.opener = null; } catch { /* ignore */ }
    return true;
  }
  return false;
}
