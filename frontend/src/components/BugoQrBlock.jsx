import { useEffect, useState } from "react";
import {
  buildQrDataUrl,
  buildQrFile,
  downloadQrImage,
} from "../utils/qrCode";
import { copyToClipboard } from "../utils/kakaoShare";

/**
 * 부고 QR 공유 블록 — 부고장·편집·공개 페이지 공통
 */
export default function BugoQrBlock({
  url = "",
  title = "부고 QR 공유",
  caption = "스마트폰으로 스캔하면 부고장으로 이동합니다",
  size = 168,
  downloadName = "bugo-qr.png",
  compact = false,
  onToast,
}) {
  const [busy, setBusy] = useState(false);
  const [qrSrc, setQrSrc] = useState("");
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setQrSrc("");
    setQrError("");
    const text = String(url || "").trim();
    if (!text) return undefined;
    (async () => {
      const dataUrl = await buildQrDataUrl(text, size);
      if (cancelled) return;
      if (dataUrl) setQrSrc(dataUrl);
      else setQrError("QR을 만들지 못했습니다");
    })();
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  if (!url) return null;

  const notify = (msg) => {
    if (typeof onToast === "function") onToast(msg);
    else window.alert(msg);
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(url);
    notify(ok ? "부고 링크를 복사했습니다" : "링크 복사에 실패했습니다");
  };

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await downloadQrImage(url, downloadName, Math.max(size, 360));
      notify(ok ? "QR 이미지를 저장했습니다" : "QR 이미지 저장에 실패했습니다");
    } catch {
      notify("QR 이미지 저장에 실패했습니다");
    } finally {
      setBusy(false);
    }
  };

  const handleShareQr = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await buildQrFile(url, downloadName, Math.max(size, 360));
      if (file && navigator.share && typeof navigator.canShare === "function") {
        try {
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "부고 QR",
              text: caption,
              files: [file],
            });
            notify("QR 공유창을 열었습니다");
            return;
          }
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: "부고", text: caption, url });
          notify("공유창을 열었습니다");
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      // 데스크톱 등 Web Share 미지원 → 저장으로 대체
      const ok = await downloadQrImage(url, downloadName, Math.max(size, 360));
      notify(
        ok
          ? "이 환경에서는 공유가 어려워 QR 이미지를 저장했습니다"
          : "공유에 실패했습니다. QR 저장을 이용해 주세요."
      );
    } catch {
      notify("공유에 실패했습니다. QR 저장을 이용해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const pad = compact ? 12 : 16;
  const btnBase = {
    flex: 1,
    minWidth: compact ? 0 : 88,
    padding: compact ? "8px 10px" : "10px 12px",
    borderRadius: 0,
    border: "1px solid rgba(120,90,50,0.22)",
    background: "#fff",
    color: "#2C241C",
    fontSize: compact ? 12 : 13,
    fontWeight: 700,
    cursor: busy ? "wait" : "pointer",
    fontFamily: "inherit",
  };

  return (
    <div
      style={{
        marginTop: compact ? 16 : 20,
        padding: pad,
        background: "transparent",
        borderRadius: 0,
        borderTop: "1px solid rgba(120,90,50,0.18)",
        borderBottom: "1px solid rgba(120,90,50,0.18)",
        textAlign: "center",
        fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
      }}
    >
      <div style={{
        fontSize: compact ? 12 : 13,
        fontWeight: 800,
        color: "#A8843A",
        marginBottom: 6,
        letterSpacing: "-0.01em",
      }}>
        {title}
      </div>
      <p style={{
        margin: "0 0 12px",
        fontSize: 12,
        color: "#6B5E50",
        lineHeight: 1.45,
        wordBreak: "keep-all",
      }}>
        {caption}
      </p>
      {qrSrc ? (
        <img
          src={qrSrc}
          alt="부고 QR코드"
          width={size}
          height={size}
          style={{
            width: size,
            height: size,
            borderRadius: 0,
            background: "#fff",
            border: "1px solid rgba(120,90,50,0.14)",
            display: "block",
            margin: "0 auto 12px",
          }}
        />
      ) : (
        <div style={{
          width: size,
          height: size,
          margin: "0 auto 12px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          border: "1px solid rgba(120,90,50,0.14)",
          color: "#6B5E50",
          fontSize: 12,
        }}>
          {qrError || "QR 생성 중…"}
        </div>
      )}
      <p style={{
        margin: "0 0 12px",
        fontSize: 11,
        color: "#6B5E50",
        wordBreak: "break-all",
        lineHeight: 1.4,
      }}>
        {url}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        <button type="button" disabled={busy || !qrSrc} onClick={handleShareQr} style={{
          ...btnBase,
          background: "#1F3556",
          color: "#fff",
          borderColor: "#1F3556",
        }}>
          QR 공유
        </button>
        <button type="button" disabled={busy || !qrSrc} onClick={handleDownload} style={btnBase}>
          QR 저장
        </button>
        <button type="button" disabled={busy} onClick={handleCopyLink} style={btnBase}>
          링크 복사
        </button>
      </div>
    </div>
  );
}
