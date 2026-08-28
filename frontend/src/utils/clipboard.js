/**
 * 클립보드 복사 — 브라우저 / Android WebView / ErusoApp 공통
 * 1) Clipboard API  2) execCommand  3) RN postMessage  4) Web Share
 * 모바일·앱 미설치 시: 설치 페이지로 유도 가능
 */
import {
  detectClientPlatform,
  getInstallPageUrl,
  isErusoNativeApp,
} from "../config/appInstall";

export async function copyToClipboard(text, options = {}) {
  const value = String(text ?? "");
  const { preferInstallIfNoApp = false } = options;
  if (!value) return { ok: false, via: "empty" };

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return { ok: true, via: "clipboard" };
    }
  } catch {
    /* WebView 등에서 NotAllowedError */
  }

  try {
    if (typeof document !== "undefined") {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.setAttribute("aria-hidden", "true");
      ta.style.cssText =
        "position:fixed;left:0;top:0;width:1px;height:1px;padding:0;margin:0;border:0;opacity:0;";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, value.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) return { ok: true, via: "execCommand" };
    }
  } catch {
    /* ignore */
  }

  try {
    if (typeof window !== "undefined" && window.ReactNativeWebView?.postMessage) {
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ type: "ERUSO_COPY", text: value })
      );
      return { ok: true, via: "native" };
    }
  } catch {
    /* ignore */
  }

  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      const payload = value.startsWith("http")
        ? { title: "이루소", text: value, url: value }
        : { title: "이루소", text: value };
      await navigator.share(payload);
      return { ok: true, via: "share" };
    }
  } catch {
    /* 사용자가 공유 취소 */
  }

  if (
    preferInstallIfNoApp &&
    !isErusoNativeApp() &&
    (detectClientPlatform() === "android" || detectClientPlatform() === "ios") &&
    typeof window !== "undefined"
  ) {
    const ret = `${window.location.pathname}${window.location.search}`;
    window.location.href = getInstallPageUrl(ret);
    return { ok: false, via: "install_redirect" };
  }

  return { ok: false, via: "none" };
}

/** 하위 호환 — true/false만 필요할 때 */
export async function copyText(text) {
  const r = await copyToClipboard(text);
  return !!r.ok;
}

function fileFromBlob(blob, fallbackName = "clipboard") {
  if (!blob) return null;
  const type = String(blob.type || "image/png");
  if (!type.startsWith("image/") && blob.name && !/\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(blob.name)) {
    return null;
  }
  const ext = (type.split("/")[1] || "png").replace("jpeg", "jpg").split("+")[0];
  const name = blob.name || `${fallbackName}.${ext}`;
  return blob instanceof File ? blob : new File([blob], name, { type: type.startsWith("image/") ? type : "image/png" });
}

function filesFromDataTransfer(dt) {
  if (!dt) return [];
  const out = [];
  if (dt.files?.length) {
    for (const f of dt.files) {
      const file = fileFromBlob(f, "clipboard");
      if (file) out.push(file);
    }
  }
  if (!out.length && dt.items?.length) {
    for (const it of dt.items) {
      if (it.kind === "file" || String(it.type || "").startsWith("image/")) {
        const raw = it.getAsFile?.();
        const file = fileFromBlob(raw, "clipboard");
        if (file) out.push(file);
      }
    }
  }
  return out;
}

/**
 * PC에서 Ctrl+C로 복사한 이미지(스크린샷·파일·그림)를 File로 읽습니다.
 * URL 텍스트는 다루지 않습니다.
 */
export async function readClipboardImageFile() {
  if (typeof navigator !== "undefined" && navigator.clipboard?.read) {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const type = (item.types || []).find((t) => String(t).startsWith("image/"));
      if (!type) continue;
      const blob = await item.getType(type);
      const file = fileFromBlob(blob, "clipboard");
      if (file) return file;
    }
  }
  throw new Error("NO_IMAGE");
}

/** Ctrl+V / 붙여넣기 이벤트에서 이미지 파일 추출 */
export function imageFilesFromPasteEvent(event) {
  return filesFromDataTransfer(event?.clipboardData);
}
