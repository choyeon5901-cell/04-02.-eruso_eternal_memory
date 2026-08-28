/**
 * ErusoNav — eruso 디자인 시스템 v0.2 상단 네비게이션 바
 *
 * 관리자 웹 전용 sticky NAV. 크림 배경 + 글래스모피즘.
 * 핸드오프 EruShared.jsx의 ErusoNav를 기반으로
 * 우리 프로젝트 라우팅(react-router)과 연동.
 *
 * props:
 *   items     array    — [{ id, label, path? }] 네비 항목
 *             path 있으면 NavLink, 없으면 onClick(id) 콜백
 *   active    string   — 현재 활성 item id (path 모드에서는 react-router 자동)
 *   onNav     function — (id) => void  (path 없는 항목 클릭)
 *   user      object   — { name } 로그인 사용자 (없으면 로그인 버튼)
 *   onLogout  function — 로그아웃 핸들러
 *   logoMode  'personal' | 'corporate'
 *   right     ReactNode — 우측 커스텀 영역 (알림 버튼 등)
 *   style     object
 *
 * 사용 예)
 *   import ErusoNav from "../components/ErusoNav";
 *
 *   const NAV_ITEMS = [
 *     { id: "home",      label: "홈",        path: "/home" },
 *     { id: "memorial",  label: "추모관 목록", path: "/memorial" },
 *   ];
 *
 *   <ErusoNav items={NAV_ITEMS} user={currentUser} onLogout={logout} />
 */
import { NavLink, useNavigate } from "react-router-dom";
import { useState } from "react";
import IrusoLogo from "./eruso/IrusoLogo";

const S = {
  nav: {
    position: "sticky",
    top: 0,
    zIndex: 50,
    background: "rgba(250,248,245,0.88)",
    backdropFilter: "blur(22px) saturate(140%)",
    WebkitBackdropFilter: "blur(22px) saturate(140%)",
    borderBottom: "1px solid rgba(31,53,86,0.06)",
    padding: "0 32px",
    display: "flex",
    alignItems: "center",
    height: 64,
    gap: 0,
  },
  logoWrap: {
    display: "flex",
    alignItems: "center",
    cursor: "pointer",
    flexShrink: 0,
    marginRight: 24,
  },
  menuWrap: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    gap: 2,
    height: "100%",
  },
  /* 공통 nav 버튼 */
  navBtn: (isActive) => ({
    display: "flex",
    alignItems: "center",
    height: "100%",
    padding: "0 14px",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 14,
    fontWeight: isActive ? 600 : 500,
    letterSpacing: "-0.011em",
    color: isActive ? "var(--eruso-navy-900)" : "var(--eruso-ink-500)",
    position: "relative",
    whiteSpace: "nowrap",
    textDecoration: "none",
    transition: "color var(--eruso-duration-sm) var(--eruso-ease)",
  }),
  /* 활성 골드 언더라인 */
  activeBar: {
    position: "absolute",
    bottom: 0,
    left: "50%",
    transform: "translateX(-50%)",
    width: 22,
    height: 2,
    background: "var(--eruso-gold-600)",
    borderRadius: 2,
  },
  rightWrap: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
    marginLeft: 16,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: "50%",
    background: "linear-gradient(135deg, var(--eruso-lavender-500), #C8B8DC)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#fff",
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 13,
    fontWeight: 600,
    flexShrink: 0,
  },
  userName: {
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 13,
    fontWeight: 500,
    color: "var(--eruso-ink-900)",
    letterSpacing: "-0.011em",
    whiteSpace: "nowrap",
  },
  logoutBtn: {
    background: "transparent",
    border: "1px solid var(--eruso-ink-200)",
    borderRadius: "var(--eruso-r-sm)",
    padding: "6px 12px",
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 12,
    fontWeight: 500,
    color: "var(--eruso-ink-500)",
    cursor: "pointer",
    letterSpacing: "-0.008em",
    transition: "all var(--eruso-duration-sm) var(--eruso-ease)",
  },
};

function NavItem({ item, active, onNav }) {
  const [hovered, setHovered] = useState(false);
  const isActive = active === item.id;

  /* path 있으면 NavLink */
  if (item.path) {
    return (
      <NavLink
        to={item.path}
        style={({ isActive: routerActive }) => ({
          ...S.navBtn(routerActive),
          textDecoration: "none",
        })}
      >
        {({ isActive: routerActive }) => (
          <>
            {item.label}
            {routerActive && <div style={S.activeBar} />}
          </>
        )}
      </NavLink>
    );
  }

  /* path 없으면 onClick 방식 */
  return (
    <button
      style={{
        ...S.navBtn(isActive),
        color: hovered && !isActive ? "var(--eruso-navy-700)" : S.navBtn(isActive).color,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onNav?.(item.id)}
    >
      {item.label}
      {isActive && <div style={S.activeBar} />}
    </button>
  );
}

export default function ErusoNav({
  items    = [],
  active,
  onNav,
  user,
  onLogout,
  logoMode = "personal",
  right,
  style    = {},
}) {
  const navigate = useNavigate();

  return (
    <nav style={{ ...S.nav, ...style }}>
      {/* 로고 */}
      <div style={S.logoWrap} onClick={() => navigate("/home")}>
        <IrusoLogo mode={logoMode} height={40} />
      </div>

      {/* 메뉴 */}
      <div style={S.menuWrap}>
        {items.map(item => (
          <NavItem key={item.id} item={item} active={active} onNav={onNav} />
        ))}
      </div>

      {/* 우측 영역 */}
      <div style={S.rightWrap}>
        {right}

        {user ? (
          <>
            <div style={S.avatar}>
              {(user.name || "U").charAt(0)}
            </div>
            <span style={S.userName}>{user.name} 님</span>
            {onLogout && (
              <button style={S.logoutBtn} onClick={onLogout}>로그아웃</button>
            )}
          </>
        ) : (
          <button
            style={{
              fontFamily: "var(--eruso-font-sans)",
              fontSize: 14, fontWeight: 500,
              padding: "9px 18px", minHeight: 38,
              background: "var(--eruso-gold-600)",
              color: "#fff", border: "none",
              borderRadius: "var(--eruso-r-sm)",
              cursor: "pointer",
              letterSpacing: "-0.008em",
            }}
            onClick={() => navigate("/login")}
          >
            로그인
          </button>
        )}
      </div>
    </nav>
  );
}
