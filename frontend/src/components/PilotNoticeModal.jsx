/**
 * 시범운영 안내 팝업 — 전 페이지 공통
 * - 인트로/영상과 무관하게, 진입 후 일정 시간 뒤 표시
 * - /community 제외
 * - 가로: 잘리지 않도록 스크롤 + 컴팩트 레이아웃
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const COMMUNITY_PATH = "/community/write";
/** 앱 스플래시 이후·웹 첫 화면 안정화 후 표시 */
const SHOW_DELAY_MS = 5200;

function useIsLandscape() {
  const [landscape, setLandscape] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(orientation: landscape)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(orientation: landscape)");
    const onChange = () => setLandscape(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", onChange);
      else mq.removeListener(onChange);
    };
  }, []);

  return landscape;
}

export default function PilotNoticeModal() {
  const location = useLocation();
  const navigate = useNavigate();
  const isLandscape = useIsLandscape();
  const [open, setOpen] = useState(false);
  const shownRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (location.pathname.startsWith("/community")) {
      setOpen(false);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return undefined;
    }
    if (shownRef.current) return undefined;

    timerRef.current = setTimeout(() => {
      shownRef.current = true;
      setOpen(true);
      timerRef.current = null;
    }, SHOW_DELAY_MS);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [location.pathname]);

  const dismiss = useCallback(() => {
    setOpen(false);
  }, []);

  const goCommunity = useCallback(() => {
    setOpen(false);
    navigate(COMMUNITY_PATH);
  }, [navigate]);

  if (location.pathname.startsWith("/community")) return null;
  if (!open) return null;

  const overlay = {
    position: "fixed",
    inset: 0,
    zIndex: 99999,
    background: "rgba(7, 13, 24, 0.72)",
    display: "flex",
    alignItems: isLandscape ? "stretch" : "center",
    justifyContent: "center",
    padding: isLandscape
      ? "max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))"
      : "24px 16px",
    boxSizing: "border-box",
    overflowY: "auto",
    WebkitOverflowScrolling: "touch",
  };

  const card = {
    width: "100%",
    maxWidth: isLandscape ? 720 : 400,
    maxHeight: isLandscape
      ? "calc(100dvh - 16px)"
      : "min(90dvh, calc(100dvh - 48px))",
    margin: isLandscape ? "auto 0" : "auto",
    background: "#FAF8F5",
    borderRadius: isLandscape ? 12 : 16,
    border: "1px solid rgba(199,166,91,0.35)",
    boxShadow: "0 20px 48px rgba(0,0,0,0.35)",
    padding: isLandscape ? "16px 20px" : "28px 24px 22px",
    textAlign: isLandscape ? "left" : "center",
    fontFamily: "'Noto Sans KR', 'Pretendard', sans-serif",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: isLandscape ? "row" : "column",
    alignItems: isLandscape ? "center" : "stretch",
    gap: isLandscape ? 20 : 0,
    overflow: "hidden",
  };

  const contentCol = {
    flex: "1 1 auto",
    minWidth: 0,
    overflowY: isLandscape ? "auto" : "visible",
    WebkitOverflowScrolling: "touch",
    maxHeight: isLandscape ? "100%" : undefined,
  };

  const eyebrow = {
    margin: 0,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.18em",
    color: "#C7A65B",
    lineHeight: 1.4,
  };

  const title = {
    margin: isLandscape ? "4px 0 0" : "10px 0 0",
    fontSize: isLandscape ? 18 : 22,
    fontWeight: 800,
    letterSpacing: "-0.03em",
    color: "#1F3556",
    lineHeight: 1.3,
  };

  const body = {
    margin: isLandscape ? "8px 0 0" : "14px 0 0",
    fontSize: isLandscape ? 13 : 15,
    fontWeight: 500,
    letterSpacing: "-0.01em",
    color: "#4B5563",
    lineHeight: isLandscape ? 1.5 : 1.65,
    whiteSpace: "pre-line",
  };

  const actions = {
    marginTop: isLandscape ? 0 : 22,
    display: "flex",
    flexDirection: "column",
    alignItems: isLandscape ? "stretch" : "center",
    justifyContent: "center",
    gap: 8,
    flex: isLandscape ? "0 0 200px" : undefined,
    width: isLandscape ? 200 : "100%",
  };

  const btn = {
    width: "100%",
    maxWidth: isLandscape ? "none" : 240,
    border: "none",
    borderRadius: 2,
    background: "#C7A65B",
    color: "#0a1628",
    fontSize: isLandscape ? 14 : 15,
    fontWeight: 700,
    letterSpacing: "0.02em",
    lineHeight: 1.2,
    padding: isLandscape ? "12px 14px" : "14px 20px",
    cursor: "pointer",
    textAlign: "center",
  };

  const btnSecondary = {
    ...btn,
    background: "transparent",
    border: "1.5px solid rgba(31,53,86,0.25)",
    color: "#1F3556",
    padding: isLandscape ? "10px 14px" : "12px 20px",
    fontWeight: 600,
  };

  const bodyText = isLandscape
    ? "현재 이루소 서비스는 테스트 운영 중입니다. 일부 기능이 제한되거나 변경될 수 있습니다.\n11월 중 정식 오픈합니다. 좋은 의견 주시면 오픈 전까지 최대한 반영하겠습니다."
    : "현재 이루소 서비스는\n테스트 운영 중입니다.\n\n일부 기능이 제한되거나\n변경될 수 있습니다.\n\n11월 중 정식 오픈합니다.\n\n좋은 의견 주시면\n오픈 전까지 최대한 반영하겠습니다.";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-notice-title"
      style={overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div style={card}>
        <div style={contentCol}>
          <p style={eyebrow}>NOTICE</p>
          <h2 id="pilot-notice-title" style={title}>
            시범운영 안내
          </h2>
          <p style={body}>{bodyText}</p>
        </div>
        <div style={actions}>
          <button type="button" style={btn} onClick={goCommunity}>
            의견게시판에 등록하기
          </button>
          <button type="button" style={btnSecondary} onClick={dismiss}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
