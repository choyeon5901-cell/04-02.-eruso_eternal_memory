/**
 * UserSiteChrome — 홈과 동일한 상단 메뉴·레이아웃 셸
 */
import UserSiteHeader from "./UserSiteHeader";
import AppBreadcrumb from "./AppBreadcrumb";
import useUserSiteChrome from "../hooks/useUserSiteChrome";

const FONT = "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif";

export default function UserSiteChrome({
  enabled = true,
  activeKey = "",
  homePath = "/home",
  children,
  className = "",
  showBreadcrumb = false,
  heroTitle,
  heroSubtitle,
  heroEyebrow,
  mainId = "main-content",
}) {
  const chrome = useUserSiteChrome({ homePath });
  const subtitle = heroSubtitle ?? chrome.roleBadgeLabel ?? "소중한 분의 추모관을 만나보세요";

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <div
      className={["user-site-page", className].filter(Boolean).join(" ")}
      style={{
        minHeight: "100vh",
        background: "var(--eruso-cream-50)",
        fontFamily: FONT,
        fontSize: 16,
        letterSpacing: "-0.011em",
        color: "var(--eruso-ink-900)",
        overflowX: "clip",
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <UserSiteHeader
        activeKey={activeKey}
        homePath={homePath}
        userName={chrome.userName}
        roleBadgeLabel={chrome.roleBadgeLabel}
        isFamilyViewer={chrome.isFamilyViewer}
        gradeBadge={chrome.gradeBadge}
        unreadNotices={chrome.unreadNotices}
        jesaAccess={chrome.jesaAccess}
        onPricing={chrome.handlePricing}
        onLogout={chrome.handleLogout}
        onConsult={chrome.handleConsult}
        onConsultHistory={chrome.handleConsultHistory}
      />

      <main id={mainId} tabIndex={-1}>
        <div style={{ height: 56, flexShrink: 0 }} aria-hidden />

        {showBreadcrumb ? (
          <div style={{ padding: "8px 20px 0" }}>
            <AppBreadcrumb variant="user" />
          </div>
        ) : null}

        {heroTitle ? (
          <div
            className="user-site-hero"
            style={{
              background: "var(--eruso-gradient-navy)",
              padding: "40px 24px 48px",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: "url(/assets/bg-bokeh-candles.jpg)",
                backgroundSize: "cover",
                backgroundPosition: "center",
                opacity: 0.18,
                mixBlendMode: "screen",
              }}
            />
            <div style={{ position: "relative", maxWidth: 1200, margin: "0 auto", textAlign: "center" }}>
              {heroEyebrow ? (
                <div
                  style={{
                    fontSize: 11,
                    letterSpacing: "0.16em",
                    color: "#C7A65B",
                    fontWeight: 500,
                    marginBottom: 8,
                  }}
                >
                  {heroEyebrow}
                </div>
              ) : null}
              <h1
                style={{
                  fontSize: "clamp(24px,3vw,34px)",
                  fontWeight: 700,
                  color: "var(--eruso-cream-100)",
                  margin: "0 0 8px",
                  letterSpacing: "-0.02em",
                  lineHeight: 1.25,
                }}
              >
                {heroTitle}
              </h1>
              {subtitle ? (
                <p
                  style={{
                    fontSize: 15,
                    color: "var(--eruso-gold-600)",
                    margin: 0,
                    letterSpacing: "0.02em",
                  }}
                >
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {children}
      </main>
    </div>
  );
}
