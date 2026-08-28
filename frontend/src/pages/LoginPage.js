/**
 * LoginPage.js — Split-layout 로그인 (Design System v0.2)
 *
 * 좌측 브랜드 패널 + 우측 로그인 폼
 *   - 카카오/네이버: 회원가입 완료 후 로그인용
 *   - 회원가입: /signup 페이지로 이동
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  MagnifyingGlass, Eye, EyeSlash,
} from "@phosphor-icons/react";
import API from "../api";
import { loginWithPassword } from "../api/authApi";
import {
  getCurrentUser, getDefaultMemorialRoomId,
  loginUserWithToken, setDefaultMemorialRoomId,
} from "../auth";
import AuthShell from "../components/AuthShell";

/* ── 디자인 토큰 — CSS 변수 참조 (theme.css 기준, HEX 하드코딩 금지) ── */
const T = {
  navy900: "var(--eruso-navy-900)",
  navy700: "var(--eruso-navy-700)",
  navy500: "var(--eruso-navy-500)",
  navy100: "var(--eruso-navy-100)",
  gold600: "var(--eruso-gold-600)",
  gold700: "var(--eruso-gold-700)",
  gold100: "var(--eruso-gold-100)",
  cream50: "var(--eruso-cream-50)",
  paper:   "var(--eruso-paper, var(--eruso-cream-50))",
  ink900:  "var(--eruso-ink-900)",
  ink600:  "var(--eruso-ink-600)",
  ink500:  "var(--eruso-ink-500)",
  ink400:  "var(--eruso-ink-400)",
  ink200:  "var(--eruso-ink-200)",
  danger:  "var(--eruso-danger)",
  font:    "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif",
  shadowSm: "0 4px 12px rgba(31,53,86,0.06)",
  shadowMd: "0 8px 24px rgba(31,53,86,0.10)",
};

/* ── 유틸: 로그인 후 랜딩 경로 ── */
async function getUserLandingPath(user, preloadedRooms) {
  // /login 세션은 사용자 영역만 — 관리자 계정이어도 /admin 으로 보내지 않음
  const userId = user?.id || user?.user_id || "";
  if (!userId) return "/home";
  try {
    let rooms = preloadedRooms;
    if (!rooms) {
      const res = await API.get("/memorial-rooms/", {
        params: { current_user_id: userId, current_user_role: user.role || "user" },
      });
      rooms = Array.isArray(res.data) ? res.data : [];
    }
    if (rooms.length === 0) return "/home";
    const savedId = getDefaultMemorialRoomId(userId);
    const defaultRoom = rooms.find(r => String(r.id) === String(savedId));
    return defaultRoom ? `/memorial/${defaultRoom.id}` : `/memorial/${rooms[0].id}`;
  } catch { return "/home"; }
}

/* ══ 보조 컴포넌트들 ══ */

/* 도움말 모달 */
const HELP_CONTENT = {
  roles: {
    title: "역할 기반 로그인 안내",
    items: [
      ["🙋 일반 방문자",    "추모관 조회, 헌화, 추모글 작성"],
      ["👨‍👩‍👧 추모관 관리자", "추모관 개설/편집, 유족 초대, 결제"],
      ["💛 유족 멤버",      "초대 코드 기반 가입, 콘텐츠 업로드"],
      ["🔒 eruso Staff",   "백오피스, SSO, 2FA"],
    ],
  },
  guest: {
    title: "게스트 로그인 안내",
    items: [
      ["❓ 게스트란?",    "회원 가입 없이 고인의 공개 추모관을 방문할 수 있는 기능입니다."],
      ["📝 입력 정보",    "고인의 성함과 생년월일을 입력하면 해당 추모관으로 이동합니다."],
      ["💬 할 수 있는 것", "추모 메시지 등록, 추모관 조회 (관리 기능 없음)"],
    ],
  },
};

function HelpModal({ type, onClose }) {
  const data = HELP_CONTENT[type];
  if (!data) return null;
  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "rgba(0,0,0,0.5)",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: 16, overflowY: "auto", WebkitOverflowScrolling: "touch",
      boxSizing: "border-box",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: "#fff", borderRadius: 2, padding: "32px 28px",
        maxWidth: 440, width: "100%",
        maxHeight: "min(90dvh, calc(100dvh - 32px))",
        overflowY: "auto", WebkitOverflowScrolling: "touch",
        margin: "auto",
        boxShadow: "0 24px 64px rgba(0,0,0,0.25)",
        boxSizing: "border-box",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: T.navy900, margin: 0 }}>{data.title}</h2>
          <button onClick={onClose} style={{
            width: 30, height: 30, borderRadius: "50%", border: `1px solid ${T.ink200}`,
            background: "#fff", cursor: "pointer", fontSize: 14, color: T.ink500,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>✕</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {data.items.map(([title, ...descs]) => (
            <div key={title} style={{
              padding: "12px 14px", background: T.cream50, borderRadius: 2,
              borderLeft: `3px solid ${T.gold600}`,
            }}>
              <strong style={{ display: "block", color: T.navy700, fontSize: 14, marginBottom: 3 }}>{title}</strong>
              {descs.map((d, i) => (
                <span key={i} style={{ color: T.ink500, fontSize: 13, lineHeight: 1.6, display: "block" }}>{d}</span>
              ))}
            </div>
          ))}
        </div>
        <button onClick={onClose} style={{
          marginTop: 20, width: "100%", padding: "12px",
          background: T.navy700, color: "#fff", border: "none",
          borderRadius: 2, fontSize: 14, fontWeight: 600, cursor: "pointer",
        }}>확인</button>
      </div>
    </div>
  );
}

/* 입력 필드 */
function Field({ label, type = "text", value, onChange, placeholder, hint, required, iconEnd }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: T.ink600, marginBottom: 7, letterSpacing: "-0.008em" }}>
        {label}{required && <span style={{ color: T.gold700, marginLeft: 3 }}>*</span>}
      </label>
      <div style={{ position: "relative" }}>
        <input
          type={type} value={value} onChange={onChange} placeholder={placeholder}
          autoComplete={type === "password" ? "current-password" : type === "email" ? "email" : "username"}
          style={{
            width: "100%", boxSizing: "border-box",
            padding: iconEnd ? "12px 38px 12px 14px" : "12px 14px",
            borderRadius: 2, border: `1px solid ${T.ink200}`,
            background: "#fff", fontSize: 14, fontFamily: T.font,
            outline: "none", letterSpacing: "-0.011em", color: T.ink900,
            transition: "border-color 0.15s",
          }}
          onFocus={e => e.currentTarget.style.borderColor = T.navy500}
          onBlur={e => e.currentTarget.style.borderColor = T.ink200}
        />
        {iconEnd && (
          <span style={{
            position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
            display: "flex", alignItems: "center", color: T.ink400,
          }}>{iconEnd}</span>
        )}
      </div>
      {hint && <div style={{ fontSize: 11, color: T.ink400, marginTop: 5, lineHeight: 1.4 }}>{hint}</div>}
    </div>
  );
}

/* 오류 박스 */
function ErrorBox({ msg }) {
  if (!msg) return null;
  return (
    <div style={{
      padding: "10px 14px", borderRadius: 2,
      background: "rgba(194,84,80,0.06)", border: "1px solid rgba(194,84,80,0.2)",
      color: T.danger, fontSize: 13, lineHeight: 1.5,
    }}>⚠️ {msg}</div>
  );
}

/* 비공개 추모관 안내 + 회원가입 유도 */
function PrivateRoomNotice() {
  return (
    <div style={{
      padding: "14px 16px", borderRadius: 2,
      background: "rgba(31,53,86,0.04)", border: `1px solid ${T.ink200}`,
      color: T.ink700, fontSize: 13, lineHeight: 1.55,
    }}>
      <div style={{ fontWeight: 700, color: T.navy900, marginBottom: 6 }}>
        비공개 추모관입니다.
      </div>
      <div style={{ color: T.ink600, marginBottom: 12 }}>
        게스트는 공개 추모관만 이용할 수 있습니다. 회원으로 가입하시면 초대를 받거나
        권한이 있는 추모관에 입장할 수 있습니다.
      </div>
      <Link
        to="/signup"
        style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          padding: "10px 14px", borderRadius: 2,
          background: T.navy700, color: "#fff",
          fontSize: 13, fontWeight: 600, textDecoration: "none",
        }}
      >
        회원가입 하기 →
      </Link>
    </div>
  );
}

/* CTA 버튼 */
function PrimaryBtn({ children, onClick, disabled, type = "submit", style: ext = {} }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{
      width: "100%", padding: "13px", borderRadius: 2, border: "none",
      background: disabled ? T.ink400 : T.navy700,
      color: "#fff", fontSize: 14, fontWeight: 600,
      cursor: disabled ? "not-allowed" : "pointer",
      letterSpacing: "-0.008em", transition: "background 0.18s",
      fontFamily: T.font, display: "flex", alignItems: "center",
      justifyContent: "center", gap: 8, ...ext,
    }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.background = T.navy900; }}
      onMouseLeave={e => { if (!disabled) e.currentTarget.style.background = T.navy700; }}
    >{children}</button>
  );
}

/* ══ 게스트 검색 영역 (탭 아래 펼쳐지는 형태) ══ */
function GuestPanel({ onClose }) {
  const navigate = useNavigate();
  const [guestName, setGuestName]   = useState("");
  const [guestBirth, setGuestBirth] = useState("");
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestError, setGuestError]     = useState("");
  const [guestPrivate, setGuestPrivate] = useState(false);
  const [guestResults, setGuestResults] = useState(null);
  const [helpType, setHelpType]         = useState(null);

  const handleGuestSearch = useCallback(async (e) => {
    e.preventDefault();
    setGuestError("");
    setGuestPrivate(false);
    setGuestResults(null);
    if (!guestName.trim()) { setGuestError("고인의 성함을 입력해 주세요."); return; }
    setGuestLoading(true);
    try {
      const params = new URLSearchParams({ deceased_name: guestName.trim() });
      if (guestBirth.trim()) {
        let b = guestBirth.trim().replace(/[-.\s]/g, "");
        if (b.length === 6) { const yy = parseInt(b.slice(0, 2), 10); b = (yy >= 25 ? "19" : "20") + b; }
        params.append("deceased_birth_date", b);
      }
      const res = await API.get(`/memorial-rooms/public-search?${params}`);
      const payload = res.data;
      const rawItems = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload?.items) ? payload.items : []);
      const rooms = rawItems.filter(
        (r) => r && (r.is_public === true || r.isPublic === true)
      );
      const match = payload?.match;
      const hasPrivate = payload?.has_private_match === true || match === "private_only";

      setGuestResults(rooms);
      if (rooms.length > 0) {
        setGuestPrivate(false);
      } else if (hasPrivate || match === "private_only") {
        setGuestPrivate(true);
      } else {
        setGuestError("일치하는 추모관을 찾지 못했습니다. 성함과 생년월일을 다시 확인해 주세요.");
      }
    } catch {
      setGuestError("검색 중 오류가 발생했습니다.");
    } finally {
      setGuestLoading(false);
    }
  }, [guestName, guestBirth]);

  return (
    <div style={{
      background: "#fff", borderRadius: 2, padding: 24,
      border: `1px solid ${T.ink200}`, boxShadow: T.shadowSm,
      marginTop: 16,
    }}>
      {helpType && <HelpModal type={helpType} onClose={() => setHelpType(null)} />}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: T.ink900, letterSpacing: "-0.011em" }}>
            고인의 추모관 찾기
          </div>
          <div style={{ fontSize: 12, color: T.ink500, marginTop: 2 }}>
            성함과 생년월일로 공개 추모관을 검색합니다
          </div>
        </div>
        <button type="button" onClick={onClose} style={{
          background: "none", border: "none", fontSize: 18, color: T.ink400,
          cursor: "pointer", lineHeight: 1, padding: 4,
        }}>✕</button>
      </div>

      <form onSubmit={handleGuestSearch} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field label="고인의 성함" value={guestName}
          onChange={e => { setGuestName(e.target.value); setGuestResults(null); setGuestPrivate(false); }}
          placeholder="예: 김영희" required />
        <Field label="생년월일" value={guestBirth}
          onChange={e => { setGuestBirth(e.target.value); setGuestResults(null); setGuestPrivate(false); }}
          placeholder="예: 500315 또는 19500315"
          hint="선택 입력 — 생년월일 기재 시 더 정확하게 검색됩니다." />

        {guestError && <ErrorBox msg={guestError} />}
        {guestPrivate ? <PrivateRoomNotice /> : null}

        <PrimaryBtn disabled={guestLoading}>
          <MagnifyingGlass size={16} weight="light" />
          {guestLoading ? "검색 중…" : "추모관 찾기"}
        </PrimaryBtn>
      </form>

      <button
        type="button"
        onClick={() => navigate("/memorials/wall?split=16")}
        style={{
          width: "100%", marginTop: 12, padding: "11px 14px",
          background: "transparent", border: `1px dashed ${T.ink200}`,
          borderRadius: 2, cursor: "pointer", color: T.ink600, fontSize: 13, fontWeight: 600,
        }}
      >
        공개 추모관 분할 보기 (최대 16)
      </button>

      {guestResults && guestResults.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <p style={{ fontSize: 12, color: T.ink500, marginBottom: 10, fontWeight: 500 }}>
            {guestResults.length}개의 추모관을 찾았습니다
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {guestResults.map(room => (
              <button key={room.id} type="button"
                onClick={() => navigate(`/memorial/${room.id}/public`, {
                  state: { guestVerified: true, guestName: guestName.trim() },
                })}
                style={{
                  width: "100%", textAlign: "left", padding: "12px 14px",
                  background: T.cream50, border: `1px solid ${T.ink200}`,
                  borderRadius: 2, cursor: "pointer", transition: "all 0.15s",
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = T.gold600; e.currentTarget.style.boxShadow = T.shadowSm; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = T.ink200; e.currentTarget.style.boxShadow = "none"; }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                    background: `linear-gradient(135deg,${T.navy900},${T.navy700})`,
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16,
                  }}>🕊️</div>
                  <div style={{ flex: 1 }}>
                    <strong style={{ display: "block", color: T.navy900, fontSize: 14 }}>{room.title}</strong>
                    <span style={{ color: T.ink400, fontSize: 12 }}>
                      {room.deceased_birth_date && `${room.deceased_birth_date} 출생`}
                      {room.deceased_death_date && ` · ${room.deceased_death_date} 별세`}
                    </span>
                  </div>
                  <span style={{ color: T.gold600, fontSize: 16 }}>→</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: 14, textAlign: "center" }}>
        <button type="button" onClick={() => setHelpType("guest")}
          style={{
            background: "none", border: `1px solid ${T.ink200}`,
            borderRadius: 2, padding: "7px 14px",
            fontSize: 12, color: T.ink500, cursor: "pointer", fontFamily: T.font,
          }}>
          게스트 이용 안내
        </button>
      </div>
    </div>
  );
}

/* ══ 메인 컴포넌트 ══ */
export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const reason   = location.state?.reason;

  const guestFromUrl = new URLSearchParams(location.search).get("guest");
  const isGuestEntry = guestFromUrl === "1" || guestFromUrl === "true";
  const [showGuest, setShowGuest] = useState(isGuestEntry);
  const [helpType, setHelpType]   = useState(null);

  /* 로그인 폼 상태 */
  const [userId, setUserId]         = useState("");
  const [password, setPassword]     = useState("");
  const [showPw, setShowPw]         = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /* 소셜 로그인 콜백에서 넘어온 에러 메시지 자동 표시 */
  const socialErrorParam = new URLSearchParams(location.search).get("social_error") || "";
  const formatSocialError = (raw) => {
    const decoded = decodeURIComponent(raw || "");
    if (decoded.includes("NOT_REGISTERED") || decoded.includes("회원가입 후")) {
      return "카카오·네이버 로그인은 회원가입 완료 후 이용할 수 있습니다. 먼저 회원가입을 진행해 주세요.";
    }
    return `소셜 로그인 오류: ${decoded}`;
  };
  const [loginError, setLoginError] = useState(
    socialErrorParam ? formatSocialError(socialErrorParam) : ""
  );

  useEffect(() => {
    if (!socialErrorParam) return;
    const decoded = decodeURIComponent(socialErrorParam);
    if (decoded.includes("NOT_REGISTERED") || decoded.includes("회원가입 후")) {
      navigate("/signup?from=social", { replace: true });
    }
  }, [socialErrorParam, navigate]);

  /* 이미 사용자 세션이 있으면 랜딩으로 — returnTo 있으면 그쪽 우선 */
  const currentUser = getCurrentUser({ context: "user" });
  const currentUserId = currentUser?.id ?? currentUser?.user_id ?? null;
  const returnToRaw = (() => {
    try {
      const q = new URLSearchParams(location.search || "");
      const fromQuery = (q.get("returnTo") || q.get("return") || "").trim();
      if (fromQuery.startsWith("/")) return fromQuery;
      const fromState = location.state?.returnTo;
      if (typeof fromState === "string" && fromState.startsWith("/")) return fromState;
    } catch {
      /* ignore */
    }
    return "";
  })();

  useEffect(() => {
    if (!currentUserId) return undefined;
    const user = getCurrentUser({ context: "user" });
    if (!user) return undefined;
    // 가족/일촌 초대는 로그인 유지 시 초대 화면으로 보내 계정 전환 가능하게
    if (
      returnToRaw.startsWith("/family/invite") ||
      returnToRaw.startsWith("/ilchon/invite")
    ) {
      navigate(returnToRaw, { replace: true });
      return undefined;
    }
    let cancelled = false;
    if (returnToRaw) {
      navigate(returnToRaw, { replace: true });
      return undefined;
    }
    getUserLandingPath(user).then((p) => {
      if (!cancelled) navigate(p, { replace: true });
    });
    return () => { cancelled = true; };
  }, [currentUserId, navigate, returnToRaw]);

  if (currentUserId) {
    return (
      <div
        aria-busy="true"
        aria-label="이동 중"
        style={{
          minHeight: "100dvh",
          background: "var(--eruso-cream-50, #F7F4EE)",
        }}
      />
    );
  }

  /* 회원 로그인 핸들러 — 기존 로직 100% 유지 */
  const handleMemberSubmit = async (e) => {
    e.preventDefault();
    setLoginError("");
    if (!userId.trim())   { setLoginError("아이디를 입력해 주세요."); return; }
    if (!password.trim()) { setLoginError("패스워드를 입력해 주세요."); return; }
    setIsSubmitting(true);
    try {
      const res = await loginWithPassword({ userId: userId.trim(), password });
      const userPayload = res.user || res;
      const user = loginUserWithToken(userPayload, res.access_token, res.refresh_token, { context: "user" });
      const rooms = res.rooms || [];
      const serverDefaultId = res.default_room_id || user.default_room_id || null;
      if (serverDefaultId) setDefaultMemorialRoomId(user.id, serverDefaultId);
      else if (rooms.length === 1) setDefaultMemorialRoomId(user.id, rooms[0].id);
      // /login 은 항상 사용자 영역 세션 — 관리자 콘솔은 /admin-login
      const path = await getUserLandingPath(user, rooms.length > 0 ? rooms : null);
      navigate(path, { replace: true });
    } catch (err) {
      // axios "Network Error"는 err.message에 먼저 옴 — 네트워크 분기를 우선 처리
      if (err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
        setLoginError(
          "서버에 연결하지 못했습니다. 모바일 데이터(LTE/5G)라면 https://erum2026.co.kr 으로 접속해 다시 시도해 주세요.",
        );
      } else {
        const msg = err?.message || err?.response?.data?.detail;
        if (typeof msg === "string" && msg.trim() && !msg.startsWith("Request failed")) {
          setLoginError(msg);
        } else {
          setLoginError("아이디 또는 패스워드를 다시 확인해 주세요.");
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── 소셜 로그인 핸들러 ──────────────────────────────────────
  const handleKakaoLogin = async () => {
    const KAKAO_KEY = process.env.REACT_APP_KAKAO_REST_API_KEY || "";
    if (!KAKAO_KEY) {
      // 키 미설정 시 자동으로 아이디 로그인으로 포커스 이동 (Alert 없음)
      document.getElementById("login-id-input")?.focus();
      return;
    }
    const redirectUri = `${window.location.origin}/auth/kakao/callback`;
    const authUrl = `https://kauth.kakao.com/oauth/authorize?client_id=${KAKAO_KEY}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code`;
    window.location.href = authUrl;
  };

  const handleNaverLogin = async () => {
    const CLIENT_ID = process.env.REACT_APP_NAVER_CLIENT_ID || "";
    if (!CLIENT_ID) {
      setLoginError("네이버 Client ID가 설정되지 않았습니다. frontend/.env.local 의 REACT_APP_NAVER_CLIENT_ID 를 넣고 프론트를 재시작해 주세요.");
      return;
    }
    const redirectUri = `${window.location.origin}/auth/naver/callback`;
    const state = Math.random().toString(36).substring(2);
    const authUrl = `https://nid.naver.com/oauth2.0/authorize?response_type=code&client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
    window.location.href = authUrl;
  };

  /* ── 렌더 ── */
  return (
    <>
      {helpType && <HelpModal type={helpType} onClose={() => setHelpType(null)} />}

      <AuthShell cardClassName="login-glass-card--auth">
        <div className="login-page">
        {reason === "login_required" && <div style={{ marginBottom: 12 }}><ErrorBox msg="로그인이 필요합니다." /></div>}
        {reason === "admin_required" && <div style={{ marginBottom: 12 }}><ErrorBox msg="CMS는 관리자 권한이 필요합니다." /></div>}

        <h1 style={{ fontSize: 24, fontWeight: 700, color: T.ink900, margin: "0 0 4px", letterSpacing: "-0.018em" }}>
          {isGuestEntry ? "추모관 찾기" : "다시 만나 반갑습니다"}
        </h1>
        <p style={{ fontSize: 13, color: T.ink500, margin: "0 0 14px", lineHeight: 1.55 }}>
          {isGuestEntry
            ? "회원 가입 없이 공개 추모관을 검색할 수 있습니다."
            : "추모관과 가족이 기다리고 있습니다."}
        </p>

        {isGuestEntry && (
          <GuestPanel onClose={() => navigate("/login", { replace: true })} />
        )}

        {isGuestEntry && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "8px 0 18px" }}>
            <div style={{ flex: 1, height: 1, background: T.ink200 }} />
            <span style={{ fontSize: 12, color: T.ink400 }}>회원이신가요? 아래에서 로그인</span>
            <div style={{ flex: 1, height: 1, background: T.ink200 }} />
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
          <button type="button" onClick={handleKakaoLogin} style={{
            width: "100%", padding: "13px", borderRadius: 2, border: "none",
            background: "#FEE500", color: "#191919",
            fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: T.font,
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          }}>
            <span>💬</span> 카카오로 로그인
          </button>
          <button type="button" onClick={handleNaverLogin} style={{
            width: "100%", padding: "13px", borderRadius: 2, border: "none",
            background: "#03C75A", color: "#fff",
            fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: T.font,
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          }}>
            <span style={{ fontWeight: 900 }}>N</span> 네이버로 로그인
          </button>
        </div>
        <p style={{ fontSize: 11, color: T.ink400, margin: "0 0 12px", lineHeight: 1.45, textAlign: "center" }}>
          카카오·네이버 로그인은 회원가입 완료 후 이용할 수 있습니다.
        </p>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <div style={{ flex: 1, height: 1, background: T.ink200 }} />
          <span style={{ fontSize: 12, color: T.ink400 }}>또는 아이디로 로그인</span>
          <div style={{ flex: 1, height: 1, background: T.ink200 }} />
        </div>

        <form onSubmit={handleMemberSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Field label="아이디" value={userId}
            onChange={e => setUserId(e.target.value)} placeholder="아이디 입력" />
          <Field label="비밀번호" type={showPw ? "text" : "password"}
            value={password} onChange={e => setPassword(e.target.value)}
            placeholder="비밀번호 입력"
            iconEnd={
              <button type="button" onClick={() => setShowPw(v => !v)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex" }}>
                {showPw
                  ? <EyeSlash size={16} color={T.ink400} weight="light" />
                  : <Eye      size={16} color={T.ink400} weight="light" />}
              </button>
            }
          />

          {loginError && <ErrorBox msg={loginError} />}

          <PrimaryBtn disabled={isSubmitting}>
            {isSubmitting ? "로그인 중…" : "로그인"}
          </PrimaryBtn>
        </form>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 12 }}>
          <Link to="/find-account" style={{ color: T.navy700, textDecoration: "none", fontWeight: 500 }}>
            비밀번호 찾기
          </Link>
          <button type="button" onClick={() => setHelpType("roles")}
            style={{ background: "none", border: "none", color: T.ink500, fontSize: 12, cursor: "pointer", padding: 0 }}>
            도움말
          </button>
        </div>

        <div className="login-page__links">
          <div className="login-page__link-box">
            <span style={{ color: T.ink400 }}>처음 방문하셨나요? </span>
            <Link to="/signup" style={{ color: T.navy700, fontWeight: 600, textDecoration: "none" }}>
              회원가입 →
            </Link>
          </div>
          <div className="login-page__link-box">
            <span style={{ color: T.ink400 }}>서비스 의견이 있으신가요? </span>
            <Link to="/community" style={{ color: T.navy700, fontWeight: 600, textDecoration: "none" }}>
              의견게시판 →
            </Link>
          </div>

          {!isGuestEntry && (
            <div className="login-page__link-box">
              <button type="button" onClick={() => setShowGuest(v => !v)}>
                🕊️ 게스트로 추모관 방문하기 {showGuest ? "▲" : "▼"}
              </button>
            </div>
          )}

          {!isGuestEntry && showGuest && <GuestPanel onClose={() => setShowGuest(false)} />}

          <div className="login-page__link-box login-page__link-box--muted">
            <span style={{ color: T.ink400 }}>추모공원 관리자이신가요? </span>
            <Link to="/admin-login" style={{ color: T.navy700, fontWeight: 600, textDecoration: "none" }}>
              관리자 로그인 →
            </Link>
          </div>

        </div>
        </div>
      </AuthShell>
    </>
  );
}
