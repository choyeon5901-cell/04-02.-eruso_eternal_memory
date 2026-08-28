/**
 * 공통 상단 네비 — 모든 사용자 화면에 명시적 「뒤로」「홈」
 * (시스템 뒤로가기만으로는 확인이 어려움)
 */
import { useNavigate } from "react-router-dom";
import { ArrowLeft, House } from "@phosphor-icons/react";

const FONT = "'Pretendard','Noto Sans KR',sans-serif";

const btnBase = {
  height: 36,
  padding: "0 14px",
  borderRadius: 2,
  fontSize: 13,
  fontWeight: 700,
  fontFamily: FONT,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  boxSizing: "border-box",
};

export default function AppBackHomeNav({
  title,
  homePath = "/home",
  extraActions = null,
  onBack,
}) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (typeof onBack === "function") {
      onBack();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(homePath);
  };

  return (
    <nav
      aria-label="페이지 이동"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        background: "rgba(250,248,245,0.96)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        borderBottom: "1px solid rgba(31,53,86,0.08)",
        padding: "10px 16px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        fontFamily: FONT,
      }}
    >
      {title ? (
        <div
          style={{
            fontSize: 15,
            fontWeight: 800,
            color: "#1f3556",
            lineHeight: 1.2,
            textAlign: "center",
          }}
        >
          {title}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          flexWrap: "wrap",
          width: "100%",
        }}
      >
        <button
          type="button"
          aria-label="이전 화면으로"
          onClick={handleBack}
          style={{
            ...btnBase,
            background: "#fff",
            border: "1px solid rgba(31,53,86,0.18)",
            color: "#1f3556",
          }}
        >
          <ArrowLeft size={15} weight="bold" />
          뒤로
        </button>
        <button
          type="button"
          aria-label="홈으로 이동"
          onClick={() => navigate(homePath)}
          style={{
            ...btnBase,
            background: "#1f3556",
            border: "none",
            color: "#fff",
          }}
        >
          <House size={15} weight="fill" />
          홈
        </button>
        {extraActions}
      </div>
    </nav>
  );
}
