import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  detectClientPlatform,
  getAppInstallMeta,
  getAppInstallUrl,
} from "../config/appInstall";
import { openOrInstallApp } from "../utils/openOrInstallApp";

const NAV = {
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  padding: "6px 14px",
  borderRadius: 2,
  border: "1.5px solid #e2e8f0",
  background: "#fff",
  color: "#1f3556",
  fontSize: 13,
  fontWeight: 600,
  textDecoration: "none",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

/**
 * 앱 설치 안내 — 스토어 등록 전 APK 링크, 등록 후 스토어 URL
 */
export default function AppInstallPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnPath = params.get("return") || "";
  const platform = detectClientPlatform();
  const meta = useMemo(() => getAppInstallMeta(), []);
  const installUrl = getAppInstallUrl(platform);

  const primaryHref =
    platform === "ios"
      ? meta.iosStoreUrl || meta.iosTestflightUrl || installUrl
      : meta.androidStoreUrl || meta.androidApkUrl || installUrl;

  const hasDirectDownload = Boolean(
    (platform === "android" && (meta.androidStoreUrl || meta.androidApkUrl)) ||
      (platform === "ios" && (meta.iosStoreUrl || meta.iosTestflightUrl))
  );

  const onOpenApp = () => {
    openOrInstallApp(returnPath || "/home");
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "linear-gradient(165deg, #1F3556 0%, #0f1c30 55%, #1a2740 100%)",
        fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
        color: "#F7F1E6",
      }}
    >
      <div style={{ maxWidth: 440, margin: "0 auto", padding: "48px 20px 64px" }}>
        <div style={{ marginBottom: 28 }}>
          <Link to="/" style={{ ...NAV, background: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.2)", color: "#F7F1E6" }}>
            웹으로 계속
          </Link>
        </div>

        <p style={{ margin: 0, fontSize: 13, letterSpacing: "0.08em", color: "#C7A65B", fontWeight: 700 }}>
          ERUSO
        </p>
        <h1 style={{ margin: "10px 0 12px", fontSize: 28, fontWeight: 800, lineHeight: 1.3 }}>
          이루소 앱 설치
        </h1>
        <p style={{ margin: "0 0 28px", fontSize: 15, lineHeight: 1.65, color: "rgba(247,241,230,0.78)" }}>
          {meta.storeReady
            ? "스토어에서 앱을 설치한 뒤 초대 링크를 다시 열어 주세요."
            : "스토어 등록 전입니다. 아래 링크로 앱을 설치한 뒤 다시 초대를 열어 주세요."}
        </p>

        <div
          style={{
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(199,166,91,0.35)",
            borderRadius: 2,
            padding: 20,
            marginBottom: 16,
          }}
        >
          {hasDirectDownload ? (
            <a
              href={primaryHref}
              style={{
                display: "block",
                textAlign: "center",
                textDecoration: "none",
                background: "#C7A65B",
                color: "#0a1628",
                fontWeight: 800,
                fontSize: 16,
                padding: "16px 18px",
                borderRadius: 2,
                marginBottom: 12,
              }}
            >
              {platform === "ios"
                ? meta.iosStoreUrl
                  ? "App Store에서 설치"
                  : "TestFlight / 설치 링크"
                : meta.androidStoreUrl
                  ? "Play 스토어에서 설치"
                  : "Android 앱 다운로드 (APK)"}
            </a>
          ) : (
            <div
              style={{
                padding: "14px 12px",
                borderRadius: 2,
                background: "rgba(0,0,0,0.25)",
                fontSize: 13,
                lineHeight: 1.6,
                color: "rgba(247,241,230,0.85)",
                marginBottom: 12,
              }}
            >
              설치 링크가 아직 설정되지 않았습니다.
              <br />
              환경변수 <code style={{ color: "#C7A65B" }}>REACT_APP_ANDROID_APK_URL</code>
              {" "}(또는 스토어 URL)을 설정해 주세요.
            </div>
          )}

          {returnPath ? (
            <button
              type="button"
              onClick={onOpenApp}
              style={{
                width: "100%",
                border: "1.5px solid rgba(199,166,91,0.55)",
                background: "transparent",
                color: "#F7F1E6",
                fontWeight: 700,
                fontSize: 14,
                padding: "12px 16px",
                borderRadius: 2,
                cursor: "pointer",
                marginBottom: 8,
              }}
            >
              앱이 이미 있으면 열기
            </button>
          ) : null}

          {returnPath ? (
            <button
              type="button"
              onClick={() => navigate(returnPath)}
              style={{
                width: "100%",
                border: "none",
                background: "transparent",
                color: "rgba(247,241,230,0.65)",
                fontWeight: 600,
                fontSize: 13,
                padding: "10px",
                cursor: "pointer",
              }}
            >
              웹에서 이어서 열기
            </button>
          ) : null}
        </div>

        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: "rgba(247,241,230,0.45)" }}>
          스토어 등록 후 <code style={{ color: "rgba(199,166,91,0.9)" }}>REACT_APP_ANDROID_STORE_URL</code> /
          <code style={{ color: "rgba(199,166,91,0.9)" }}> REACT_APP_IOS_STORE_URL</code>만 넣으면
          이 화면이 스토어로 이동합니다.
        </p>
      </div>
    </main>
  );
}
