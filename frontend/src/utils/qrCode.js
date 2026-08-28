/**
 * 부고/추모 링크용 QR — 클라이언트 생성 (외부 fetch CORS 회피)
 */
import QRCode from "qrcode";

/**
 * @param {string} data
 * @param {number} [size=200]
 * @returns {Promise<string>} data URL (png)
 */
export async function buildQrDataUrl(data, size = 200) {
  const text = String(data || "").trim();
  if (!text) return "";
  const s = Math.max(80, Math.min(1024, Number(size) || 200));
  try {
    return await QRCode.toDataURL(text, {
      width: s,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#1F3556", light: "#FFFFFF" },
    });
  } catch {
    return "";
  }
}

/** @deprecated 표시용은 buildQrDataUrl 사용. 호환용 동기 URL(미사용 권장) */
export function buildQrImageUrl(data, size = 200) {
  const text = String(data || "").trim();
  if (!text) return "";
  const s = Math.max(80, Math.min(512, Number(size) || 200));
  return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&margin=10&ecc=M&data=${encodeURIComponent(text)}`;
}

/**
 * data URL → Blob
 * @param {string} dataUrl
 * @returns {Blob|null}
 */
export function dataUrlToBlob(dataUrl) {
  try {
    const parts = String(dataUrl || "").split(",");
    if (parts.length < 2) return null;
    const mime = parts[0].match(/:(.*?);/)?.[1] || "image/png";
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

/** QR 이미지 다운로드 (로컬 생성) */
export async function downloadQrImage(data, filename = "bugo-qr.png", size = 400) {
  const dataUrl = await buildQrDataUrl(data, size);
  if (!dataUrl) return false;
  try {
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) return false;
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename || "bugo-qr.png";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
    return true;
  } catch {
    // 일부 WebView: download 속성 미지원 → 새 탭 데이터 URL
    try {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    } catch {
      return false;
    }
  }
}

/** Web Share용 File 생성 */
export async function buildQrFile(data, filename = "bugo-qr.png", size = 400) {
  const dataUrl = await buildQrDataUrl(data, size);
  if (!dataUrl) return null;
  const blob = dataUrlToBlob(dataUrl);
  if (!blob) return null;
  try {
    return new File([blob], filename, { type: blob.type || "image/png" });
  } catch {
    return null;
  }
}
