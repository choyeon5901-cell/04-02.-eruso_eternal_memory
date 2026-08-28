/**
 * IdleScreen.jsx — 키오스크 대기 화면
 * 음성 우선 + 대형 터치 메뉴 (이모지 없음 · 엄숙한 톤)
 */
import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  MapPin,
  CalendarBlank,
  SquaresFour,
  HandsPraying,
  Buildings,
  PhoneCall,
  Microphone,
  CaretLeft,
} from "@phosphor-icons/react";
import MicButton from "./MicButton";

const KIOSK_API = process.env.REACT_APP_KIOSK_API || "http://localhost:1220";

const T = {
  gold: "#C7A65B",
  goldDim: "rgba(199,166,91,0.35)",
  cream: "#F5F1E8",
  creamMuted: "rgba(245,241,232,0.62)",
  creamSoft: "rgba(245,241,232,0.42)",
  ink: "#0B1220",
  panel: "rgba(18,26,40,0.72)",
  line: "rgba(199,166,91,0.28)",
  font: "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif",
};

const BTN_GOLD = {
  background: T.gold,
  color: T.ink,
  border: "none",
  borderRadius: 2,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: T.font,
};

const BTN_GHOST = {
  background: "rgba(245,241,232,0.06)",
  color: T.cream,
  border: `1px solid ${T.line}`,
  borderRadius: 2,
  cursor: "pointer",
  fontFamily: T.font,
};

const INPUT_STYLE = {
  fontSize: 26,
  padding: "18px 20px",
  borderRadius: 2,
  border: `1px solid ${T.line}`,
  background: "rgba(8,12,20,0.55)",
  color: T.cream,
  outline: "none",
  width: "100%",
  boxSizing: "border-box",
  fontFamily: T.font,
  letterSpacing: "-0.01em",
};

function blockBubble(e) {
  e.stopPropagation();
  e.nativeEvent?.stopImmediatePropagation?.();
}

function speakLocal(text) {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ko-KR";
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
}

export default function IdleScreen({
  onStartVoice,
  onRegisterReset,
  onSearchName,
  onStaffCall,
  onAnniversarySearch,
  apiOnline = true,
}) {
  const navigate = useNavigate();
  const [time, setTime] = useState(new Date());
  const [mode, setMode] = useState("idle");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const nameRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (mode === "search" || mode === "anniversary") {
      const t = setTimeout(() => {
        try { nameRef.current?.focus(); } catch { /* ignore */ }
      }, 150);
      return () => clearTimeout(t);
    }
  }, [mode]);

  const reset = useCallback(() => {
    setMode("idle");
    setName("");
    setErrMsg("");
    setLoading(false);
  }, []);

  useEffect(() => {
    if (onRegisterReset) onRegisterReset(reset);
  }, [onRegisterReset, reset]);

  const timeStr = time.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  const dateStr = time.toLocaleDateString("ko-KR", {
    year: "numeric", month: "long", day: "numeric", weekday: "long",
  });

  const handleTextSearch = useCallback(() => {
    const q = name.trim();
    if (!q) { setErrMsg("성함을 입력해 주세요."); return; }
    setLoading(true);
    if (mode === "anniversary" && onAnniversarySearch) {
      onAnniversarySearch(q);
    } else if (onSearchName) {
      onSearchName(q);
    } else {
      navigate("/kiosk/location", { state: { from: "kiosk", name: q } });
    }
  }, [name, mode, navigate, onSearchName, onAnniversarySearch]);

  const handleStaffCall = useCallback(async () => {
    speakLocal("직원을 호출하고 있습니다. 잠시만 기다려 주세요.");
    if (onStaffCall) { onStaffCall(); return; }
    try { await fetch(`${KIOSK_API}/api/staff-call`, { method: "POST" }); } catch { /* ignore */ }
  }, [onStaffCall]);

  const PageWrap = ({ children }) => (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 28,
        padding: "0 32px",
        overflow: "auto",
        fontFamily: T.font,
      }}
      onClick={blockBubble}
    >
      {children}
    </div>
  );

  if (mode === "search" || mode === "anniversary") {
    const isAnniv = mode === "anniversary";
    return (
      <PageWrap>
        <div style={{ textAlign: "center" }}>
          <p style={S.eyebrow}>{isAnniv ? "기일 안내" : "위치 안내"}</p>
          <h2 style={S.pageTitle}>
            {isAnniv ? "기일 확인" : "봉안함 위치"}
          </h2>
          <p style={S.lead}>고인의 성함을 입력하시거나 음성으로 말씀해 주세요</p>
        </div>

        <div
          style={{ width: "100%", maxWidth: 520, display: "flex", flexDirection: "column", gap: 14 }}
          onClick={blockBubble}
        >
          <label style={{ color: T.creamMuted, fontSize: 15, letterSpacing: "0.04em" }}>
            고인의 성함
          </label>
          <input
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { blockBubble(e); if (e.key === "Enter") handleTextSearch(); }}
            onClick={blockBubble}
            onFocus={blockBubble}
            placeholder="예: 홍길동"
            style={INPUT_STYLE}
            autoComplete="off"
          />

          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 4 }}>
            <span style={{ color: T.creamSoft, fontSize: 15 }}>또는</span>
            <button
              type="button"
              onClick={(e) => { blockBubble(e); onStartVoice?.(); }}
              style={{ ...BTN_GHOST, padding: "12px 18px", fontSize: 16, minHeight: 48, display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <Microphone size={18} weight="light" color={T.gold} />
              음성 입력
            </button>
          </div>

          {errMsg && (
            <div style={S.errorBox}>{errMsg}</div>
          )}

          <button
            type="button"
            onClick={(e) => { blockBubble(e); handleTextSearch(); }}
            disabled={loading || !name.trim()}
            style={{
              ...BTN_GOLD,
              padding: "18px",
              fontSize: 20,
              marginTop: 8,
              minHeight: 60,
              opacity: (!name.trim() || loading) ? 0.45 : 1,
            }}
          >
            {loading ? "검색 중…" : (isAnniv ? "기일 확인" : "위치 검색")}
          </button>
        </div>

        <button type="button" onClick={reset} style={{ ...BTN_GHOST, padding: "14px 28px", fontSize: 17, minHeight: 52, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <CaretLeft size={18} weight="bold" />
          처음으로
        </button>
      </PageWrap>
    );
  }

  const MENUS = [
    {
      Icon: MapPin,
      label: "봉안함 위치",
      sub: "위치 찾기",
      action: () => setMode("search"),
    },
    {
      Icon: CalendarBlank,
      label: "기일 확인",
      sub: "기일 안내",
      action: () => setMode("anniversary"),
    },
    {
      Icon: SquaresFour,
      label: "추모관 분할",
      sub: "16분할 보기",
      action: () => {
        speakLocal("공개 추모관 분할 보기로 이동합니다.");
        navigate("/memorials/wall?split=16");
      },
    },
    {
      Icon: HandsPraying,
      label: "참배 예약",
      sub: "예약 안내",
      action: () => navigate("/kiosk/location", { state: { from: "kiosk", askField: "reservation" } }),
    },
    {
      Icon: Buildings,
      label: "시설 안내",
      sub: "동선 · 편의",
      action: () => navigate("/kiosk/facility-info"),
    },
    {
      Icon: PhoneCall,
      label: "직원 호출",
      sub: "도움 요청",
      action: handleStaffCall,
    },
  ];

  return (
    <div style={S.root}>
      <style>{`
        @keyframes kiosk-breathe {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 1; }
        }
        .kiosk-idle-tile:hover {
          border-color: rgba(199,166,91,0.55) !important;
          background: rgba(24,32,48,0.92) !important;
        }
        .kiosk-idle-tile:active {
          transform: scale(0.985);
        }
      `}</style>

      {/* 브랜드 · 시각 */}
      <header style={S.header}>
        <div style={S.status}>
          <span style={{
            ...S.dot,
            background: apiOnline ? "#7A9E7E" : "#B07070",
            animation: apiOnline ? "kiosk-breathe 3.2s ease-in-out infinite" : "none",
          }} />
          {apiOnline ? "안내 준비됨" : "연결 확인 중"}
        </div>
        <p style={S.eyebrow}>eternal memory</p>
        <h1 style={S.brand}>은하수공원 봉안당</h1>
        <div style={S.rule} />
        <p style={S.date}>{dateStr}</p>
        <p style={S.clock}>{timeStr}</p>
      </header>

      {/* 음성 */}
      <section style={S.voicePanel}>
        <MicButton status="idle" onPress={() => onStartVoice?.()} compact />
        <p style={S.voiceHint}>
          버튼을 누른 뒤{" "}
          <span style={{ color: T.cream }}>고인 성함과 찾으시는 내용</span>
          을 말씀해 주세요
        </p>
      </section>

      {/* 메뉴 */}
      <nav style={S.grid} aria-label="안내 메뉴">
        {MENUS.map((item) => (
          <button
            key={item.label}
            type="button"
            className="kiosk-idle-tile"
            onClick={item.action}
            style={S.tile}
          >
            <item.Icon size={28} weight="light" color={T.gold} />
            <span style={S.tileLabel}>{item.label}</span>
            <span style={S.tileSub}>{item.sub}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

const S = {
  root: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 22,
    padding: "16px 28px 24px",
    overflow: "hidden",
    fontFamily: T.font,
    background:
      "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(31,53,86,0.45) 0%, transparent 70%), transparent",
  },
  header: {
    textAlign: "center",
    position: "relative",
    width: "100%",
    maxWidth: 920,
  },
  status: {
    position: "absolute",
    top: 0,
    right: 0,
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 12,
    letterSpacing: "0.06em",
    color: T.creamSoft,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: "50%",
    display: "inline-block",
  },
  eyebrow: {
    margin: 0,
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: "0.28em",
    textTransform: "uppercase",
    color: T.gold,
  },
  brand: {
    margin: "10px 0 0",
    fontSize: "clamp(28px, 3.2vw, 40px)",
    fontWeight: 650,
    letterSpacing: "-0.02em",
    color: T.cream,
  },
  rule: {
    width: 48,
    height: 1,
    margin: "14px auto 12px",
    background: `linear-gradient(90deg, transparent, ${T.gold}, transparent)`,
  },
  date: {
    margin: 0,
    fontSize: 15,
    color: T.creamMuted,
    letterSpacing: "-0.01em",
  },
  clock: {
    margin: "6px 0 0",
    fontSize: "clamp(36px, 4.5vw, 52px)",
    fontWeight: 500,
    color: T.cream,
    fontVariantNumeric: "tabular-nums",
    letterSpacing: "-0.03em",
    lineHeight: 1.1,
  },
  voicePanel: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
    padding: "18px 28px 16px",
    width: "100%",
    maxWidth: 440,
    background: T.panel,
    border: `1px solid ${T.line}`,
    borderRadius: 2,
    backdropFilter: "blur(12px)",
  },
  voiceHint: {
    margin: 0,
    color: T.creamMuted,
    fontSize: 15,
    textAlign: "center",
    lineHeight: 1.55,
    maxWidth: 340,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: 12,
    width: "100%",
    maxWidth: 920,
  },
  tile: {
    background: "rgba(14,20,32,0.78)",
    border: `1px solid ${T.line}`,
    borderRadius: 2,
    padding: "22px 14px 18px",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
    minHeight: 124,
    outline: "none",
    transition: "border-color 0.2s, background 0.2s, transform 0.15s",
    fontFamily: T.font,
  },
  tileLabel: {
    color: T.cream,
    fontSize: 17,
    fontWeight: 650,
    letterSpacing: "-0.02em",
    textAlign: "center",
  },
  tileSub: {
    color: T.creamSoft,
    fontSize: 12,
    letterSpacing: "0.04em",
  },
  pageTitle: {
    margin: "8px 0 0",
    fontSize: 32,
    fontWeight: 650,
    color: T.cream,
    letterSpacing: "-0.02em",
  },
  lead: {
    margin: "12px 0 0",
    color: T.creamMuted,
    fontSize: 17,
    textAlign: "center",
    lineHeight: 1.5,
  },
  errorBox: {
    padding: "14px 16px",
    background: "rgba(120,40,40,0.2)",
    border: "1px solid rgba(180,100,100,0.35)",
    borderRadius: 2,
    color: "#E8C4C4",
    fontSize: 16,
    textAlign: "center",
  },
};
