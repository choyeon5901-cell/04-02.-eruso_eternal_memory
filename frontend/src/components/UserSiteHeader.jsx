/**
 * UserSiteHeader — 사용자 사이트 공통 상단 메뉴
 * 홈과 동일: 마이페이지·포인트·알림·게시판·일촌·가족·나의부고·이용신청·상담내역 + 뒤로·홈·로그아웃
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  ChatCircle,
  Coins,
  FlowerLotus,
  House,
  List,
  Lock,
  Newspaper,
  NotePencil,
  SignOut,
  Sparkle,
  User,
  UsersThree,
} from "@phosphor-icons/react";
import MobileSitemapDrawer, {
  HamburgerButton,
  SITEMAP_ICON_PROPS,
} from "./MobileSitemapDrawer";

const FONT = "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif";

export const USER_SITE_NAV_CARD = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "5px 12px 5px 9px",
  borderRadius: 2,
  border: "1.5px solid #e2e8f0",
  background: "#fff",
  color: "#1f3556",
  fontSize: 13,
  fontWeight: 500,
  cursor: "pointer",
  fontFamily: FONT,
  letterSpacing: "-0.01em",
  boxShadow: "0 1px 4px rgba(31,53,86,0.06)",
  transition: "box-shadow 0.15s, border-color 0.15s, background 0.15s",
  whiteSpace: "nowrap",
  flexShrink: 0,
};

export default function UserSiteHeader({
  userName = "사용자",
  roleBadgeLabel = "",
  isFamilyViewer = false,
  gradeBadge = null,
  unreadNotices = 0,
  jesaAccess = null,
  homePath = "/home",
  activeKey = "",
  onPricing,
  onLogout,
  onConsult,
  onConsultHistory,
}) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const unreadBadgeText = unreadNotices > 99 ? "99+" : String(unreadNotices);
  const navCard = USER_SITE_NAV_CARD;

  useEffect(() => {
    setMenuOpen(false);
  }, []);

  const goPricing = () => {
    if (typeof onPricing === "function") onPricing();
    else navigate("/pricing");
  };

  const handleLogout = () => {
    if (typeof onLogout === "function") onLogout();
  };

  const isActive = (key) => activeKey === key;

  return (
    <>
      <header
        id="primary-nav"
        className="user-home-header"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 100,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "nowrap",
          gap: 12,
          padding: "0 20px 0 24px",
          height: 56,
          background: "rgba(255,255,255,0.96)",
          backdropFilter: "blur(20px) saturate(140%)",
          WebkitBackdropFilter: "blur(20px) saturate(140%)",
          borderBottom: "1px solid rgba(31,53,86,0.08)",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flex: "1 1 auto",
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          <button
            type="button"
            onClick={() => navigate(homePath)}
            aria-label="홈"
            style={{
              width: 32,
              height: 32,
              borderRadius: 2,
              flexShrink: 0,
              background: "var(--eruso-gradient-navy)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            <span style={{ color: "var(--eruso-gold-600)", fontSize: 16, fontWeight: 800 }}>E</span>
          </button>
          <span
            className="header-brand-name"
            style={{
              color: "var(--eruso-navy-900,#1F3556)",
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: "0.02em",
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            영원한 기억 속으로
          </span>
          <div
            className="header-divider"
            style={{ width: 1, height: 18, background: "#e2e8f0", flexShrink: 0 }}
          />
          <span
            className="header-username"
            style={{
              fontSize: 13,
              color: "#1f3556",
              fontWeight: 600,
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            {userName} 님
          </span>
          {roleBadgeLabel ? (
            isFamilyViewer ? (
              <span
                className="header-grade-badge"
                style={{
                  marginLeft: 2,
                  padding: "3px 10px",
                  borderRadius: 2,
                  border: "1px solid rgba(31,53,86,0.14)",
                  background: "rgba(31,53,86,0.06)",
                  color: "#1f3556",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "-0.01em",
                  fontFamily: FONT,
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                  maxWidth: "min(40vw, 240px)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  flexShrink: 1,
                }}
              >
                {roleBadgeLabel}
              </span>
            ) : (
              <button
                type="button"
                className="header-grade-badge"
                onClick={goPricing}
                aria-label={`${roleBadgeLabel} · 요금제 보기`}
                title={`${roleBadgeLabel} · 요금제`}
                style={{
                  marginLeft: 2,
                  padding: "3px 10px",
                  borderRadius: 2,
                  border: `1px solid ${gradeBadge?.style?.border || "rgba(199,166,91,0.45)"}`,
                  background: gradeBadge?.style?.background || "rgba(199,166,91,0.18)",
                  color: gradeBadge?.style?.color || "#8a6d2b",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "-0.01em",
                  cursor: "pointer",
                  fontFamily: FONT,
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                  maxWidth: "min(40vw, 240px)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  flexShrink: 1,
                }}
              >
                {roleBadgeLabel}
              </button>
            )
          ) : null}
        </div>

        <div
          className="user-home-nav-desktop"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            flex: "0 0 auto",
            flexShrink: 0,
            overflowX: "auto",
            scrollbarWidth: "none",
          }}
        >
          <button
            type="button"
            onClick={() => navigate("/mypage")}
            className="nav-card-btn"
            style={navCard}
            aria-current={isActive("mypage") ? "page" : undefined}
          >
            <User size={16} weight="regular" />
            <span className="nav-btn-text">마이페이지</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/points")}
            className="nav-card-btn"
            style={navCard}
            aria-current={isActive("points") ? "page" : undefined}
          >
            <Coins size={16} weight="regular" />
            <span className="nav-btn-text">포인트</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/my/notices")}
            className="nav-card-btn"
            style={{ ...navCard, position: "relative" }}
            aria-label={unreadNotices > 0 ? `알림, 읽지 않음 ${unreadNotices}건` : "알림"}
            aria-current={isActive("notices") ? "page" : undefined}
          >
            <span style={{ position: "relative", display: "inline-flex" }}>
              <Bell size={16} weight="regular" />
              {unreadNotices > 0 && (
                <span
                  aria-hidden
                  style={{
                    position: "absolute",
                    top: -7,
                    right: -10,
                    minWidth: 16,
                    height: 16,
                    padding: "0 4px",
                    borderRadius: 2,
                    background: "#c45c4a",
                    color: "#fff",
                    fontSize: 10,
                    fontWeight: 700,
                    lineHeight: "16px",
                    textAlign: "center",
                    boxSizing: "border-box",
                    boxShadow: "0 0 0 2px #fff",
                  }}
                >
                  {unreadBadgeText}
                </span>
              )}
            </span>
            <span className="nav-btn-text">알림</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/my/community")}
            className="nav-card-btn"
            style={navCard}
            aria-current={isActive("community") ? "page" : undefined}
          >
            <ChatCircle size={16} weight="regular" />
            <span className="nav-btn-text">게시판</span>
          </button>
          {!isFamilyViewer && (
            <>
              <button
                type="button"
                onClick={() => navigate("/my/ilchon")}
                className="nav-card-btn"
                style={navCard}
                aria-current={isActive("ilchon") ? "page" : undefined}
              >
                <UsersThree size={16} weight="regular" />
                <span className="nav-btn-text">일촌</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/my/family")}
                className="nav-card-btn"
                style={navCard}
                aria-current={isActive("family") ? "page" : undefined}
              >
                <UsersThree size={16} weight="fill" />
                <span className="nav-btn-text">가족</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/my/funeral-notices")}
                className="nav-card-btn"
                style={navCard}
                aria-current={isActive("funeral") ? "page" : undefined}
              >
                <Newspaper size={16} weight="regular" />
                <span className="nav-btn-text">나의부고</span>
              </button>
              <button
                type="button"
                onClick={() => onConsult?.()}
                className="nav-card-btn"
                style={navCard}
              >
                <NotePencil size={16} weight="regular" />
                <span className="nav-btn-text">이용신청</span>
              </button>
              <button
                type="button"
                onClick={() => onConsultHistory?.()}
                className="nav-card-btn"
                style={navCard}
              >
                <List size={16} weight="regular" />
                <span className="nav-btn-text">상담내역</span>
              </button>
            </>
          )}
          <div style={{ width: 1, height: 22, background: "#e2e8f0", margin: "0 2px", flexShrink: 0 }} />
          <button type="button" onClick={() => navigate(-1)} className="nav-card-btn" style={navCard}>
            <ArrowLeft size={16} weight="regular" />
            <span className="nav-btn-text">뒤로</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(homePath)}
            className="nav-card-btn"
            style={navCard}
            aria-label="홈"
            aria-current={isActive("home") ? "page" : undefined}
          >
            <House size={16} weight="regular" />
            <span className="nav-btn-text">홈</span>
          </button>
          <button type="button" onClick={handleLogout} className="nav-card-btn" style={navCard}>
            <Lock size={16} weight="regular" />
            <span className="nav-btn-text">로그아웃</span>
          </button>
        </div>

        <div className="user-home-nav-mobile" style={{ display: "none", flexShrink: 0 }}>
          <HamburgerButton onClick={() => setMenuOpen(true)} badgeCount={unreadNotices} />
        </div>
      </header>

      <MobileSitemapDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="전체 메뉴"
        subtitle={`${userName} 님`}
        items={[
          { id: "mypage", label: "마이페이지", icon: <User {...SITEMAP_ICON_PROPS} />, to: "/mypage", active: isActive("mypage") },
          { id: "points", label: "포인트 구매", icon: <Coins {...SITEMAP_ICON_PROPS} />, to: "/points", active: isActive("points") },
          { id: "notices", label: "알림", icon: <Bell {...SITEMAP_ICON_PROPS} />, to: "/my/notices", badge: unreadNotices, active: isActive("notices") },
          { id: "community", label: "게시판", icon: <ChatCircle {...SITEMAP_ICON_PROPS} />, to: "/my/community", active: isActive("community") },
          ...(!isFamilyViewer
            ? [
                { id: "ilchon", label: "일촌", icon: <UsersThree {...SITEMAP_ICON_PROPS} />, to: "/my/ilchon", active: isActive("ilchon") },
                { id: "family", label: "가족 구성원", icon: <UsersThree {...SITEMAP_ICON_PROPS} />, to: "/my/family", active: isActive("family") },
                { id: "funeral", label: "나의부고", icon: <Newspaper {...SITEMAP_ICON_PROPS} />, to: "/my/funeral-notices", active: isActive("funeral") },
                { id: "consult", label: "이용신청 접수하기", icon: <NotePencil {...SITEMAP_ICON_PROPS} />, onClick: () => onConsult?.() },
                { id: "history", label: "상담내역", icon: <List {...SITEMAP_ICON_PROPS} />, onClick: () => onConsultHistory?.() },
              ]
            : []),
          { id: "home", label: "홈", icon: <House {...SITEMAP_ICON_PROPS} color="#F7F1E6" />, to: homePath, variant: "inverted", active: isActive("home") },
          { id: "back", label: "뒤로", icon: <ArrowLeft {...SITEMAP_ICON_PROPS} />, onClick: () => navigate(-1) },
          ...(!isFamilyViewer
            ? [
                {
                  id: "jesa-reserve",
                  label: jesaAccess?.has_active_pass ? "제사당 입장" : "제사당예약하기",
                  icon: <FlowerLotus {...SITEMAP_ICON_PROPS} />,
                  to: "/service-select",
                },
                {
                  id: "jesa-trial",
                  label: "제사당 무료체험",
                  icon: <Sparkle {...SITEMAP_ICON_PROPS} />,
                  to: "/service-select?mode=trial",
                },
              ]
            : []),
        ]}
        footerItems={[
          {
            id: "logout",
            label: "로그아웃",
            icon: <SignOut {...SITEMAP_ICON_PROPS} color="#F7F1E6" />,
            onClick: handleLogout,
            variant: "full",
            inverted: true,
          },
        ]}
      />
    </>
  );
}
