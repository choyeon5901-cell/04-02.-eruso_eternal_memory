/**
 * frontend/src/pages/MyPage.js — v0.2
 * 정렬: 가운데 기준 / 긴 값 잘림 방지 / 요금제 등급 뱃지
 */
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import API from "../api";
import {
  getCurrentUser,
  logoutUser,
  isAdminMypageContext,
  isFamilyMemberAccount,
  resolveHomePath,
} from "../auth";
import AppBackHomeNav from "../components/AppBackHomeNav";
import AppBreadcrumb from "../components/AppBreadcrumb";
import UserSiteChrome from "../components/UserSiteChrome";
import { getPlanGradeBadge, formatSubscriptionUsagePeriod } from "../data/planCatalog";

const SHORTCUT_TONES = [
  { bg: "rgba(31,53,86,0.09)", border: "rgba(31,53,86,0.24)", color: "#1f3556", hover: "rgba(31,53,86,0.16)" },
  { bg: "rgba(199,166,91,0.16)", border: "rgba(199,166,91,0.42)", color: "#8a6d2b", hover: "rgba(199,166,91,0.26)" },
  { bg: "rgba(205,127,50,0.12)", border: "rgba(205,127,50,0.38)", color: "#8B5A2B", hover: "rgba(205,127,50,0.22)" },
  { bg: "rgba(168,169,173,0.18)", border: "rgba(107,114,128,0.32)", color: "#4B5563", hover: "rgba(168,169,173,0.28)" },
  { bg: "rgba(56,120,150,0.11)", border: "rgba(56,120,150,0.3)", color: "#1e4d63", hover: "rgba(56,120,150,0.2)" },
  { bg: "rgba(196,92,74,0.1)", border: "rgba(196,92,74,0.3)", color: "#9a3d32", hover: "rgba(196,92,74,0.18)" },
];

function PlanBadge({ badge, onClick, size = "md" }) {
  if (!badge) return null;
  const compact = size === "sm";
  return (
    <button
      type="button"
      className="mypage-btn mypage-plan-badge"
      onClick={onClick}
      aria-label={`${badge.label} · 요금제 보기`}
      title={`${badge.label} · 요금제`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        maxWidth: "100%",
        padding: compact ? "5px 12px" : "7px 16px",
        borderRadius: 2,
        border: `1.5px solid ${badge.style.border}`,
        background: badge.style.background,
        color: badge.style.color,
        fontSize: compact ? 12 : 13,
        fontWeight: 700,
        letterSpacing: "-0.01em",
        cursor: "pointer",
        fontFamily: "inherit",
        lineHeight: 1.2,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {badge.label}
    </button>
  );
}

function MyPageStyles() {
  return (
    <style>{`
      .mypage-page .mypage-btn {
        transition:
          background 0.15s ease,
          border-color 0.15s ease,
          color 0.15s ease,
          box-shadow 0.15s ease,
          transform 0.12s ease,
          opacity 0.15s ease;
      }
      .mypage-page .mypage-btn:hover:not(:disabled) {
        transform: translateY(-2px);
        box-shadow: 0 6px 16px rgba(31,53,86,0.14);
      }
      .mypage-page .mypage-btn:active:not(:disabled) {
        transform: translateY(1px);
        box-shadow: inset 0 2px 4px rgba(31,53,86,0.18);
      }
      .mypage-page .mypage-shortcut-btn:hover:not(:disabled) {
        filter: brightness(0.97);
      }
      .mypage-page .mypage-btn-primary:hover:not(:disabled) {
        background: var(--eruso-navy-800, #162a44) !important;
      }
      .mypage-page .mypage-btn-ghost:hover:not(:disabled) {
        background: var(--eruso-navy-50, #f0f4f8) !important;
      }
      .mypage-page .mypage-btn-logout:hover:not(:disabled) {
        background: #fde8e6 !important;
      }
      .mypage-page .mypage-plan-badge:hover:not(:disabled) {
        filter: brightness(1.04);
      }
    `}</style>
  );
}

function MyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const inAdminContext = isAdminMypageContext(location);
  const homePath = resolveHomePath({ adminContext: inAdminContext });
  const returnTo = location.state?.returnTo;

  const user = inAdminContext
    ? getCurrentUser({ context: "admin" })
    : (getCurrentUser({ context: "user" }) || getCurrentUser({ allowAdminFallback: true }));

  const familyMember = !inAdminContext && isFamilyMemberAccount(user);
  const userId = user?.id || user?.user_id;
  const [planCode, setPlanCode] = useState(
    () => String(user?.plan_code || user?.selected_plan || "FREE").toUpperCase()
  );
  const [subscription, setSubscription] = useState(null);

  useEffect(() => {
    if (!userId || inAdminContext) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/v1/me/subscription");
        const code = String(res.data?.plan_code || "FREE").toUpperCase();
        if (!cancelled) {
          setPlanCode(code);
          setSubscription(res.data || null);
        }
      } catch {
        /* keep default */
      }
    })();
    return () => { cancelled = true; };
  }, [userId, inAdminContext]);

  const gradeBadge = getPlanGradeBadge(planCode);
  const usagePeriod = formatSubscriptionUsagePeriod(subscription);
  const goPricing = () => navigate("/pricing");

  const handleLogout = () => {
    if (inAdminContext) {
      logoutUser({ context: "admin" });
      navigate("/admin-login", { replace: true });
      return;
    }
    logoutUser({ context: "user" });
    navigate("/login", { replace: true });
  };

  const handleBack = () => {
    if (returnTo) {
      navigate(returnTo, { replace: false });
      return;
    }
    if (inAdminContext) {
      navigate("/admin/home", { replace: false });
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(homePath);
  };

  const goHome = () => navigate(homePath);
  const initial = (user?.name || user?.login_id || "U")[0].toUpperCase();
  const displayName = user?.name || "—";

  const infoRows = [
    { label: "이름", value: displayName, tone: 0 },
    { label: "요금제", isPlanBadge: true, tone: 1 },
    ...(usagePeriod
      ? [{
          label: usagePeriod.label,
          value: `${usagePeriod.priceLabel} · ${usagePeriod.untilLabel}`,
          note: usagePeriod.note,
          tone: 2,
        }]
      : []),
  ];

  const historyItems = [
    { label: "포인트", path: "/points" },
    ...(!familyMember
      ? [
          { label: "요금제", path: "/pricing" },
          { label: "가족", path: "/my/family" },
          { label: "일촌", path: "/my/ilchon" },
        ]
      : []),
    { label: "알림", path: "/my/notices" },
    { label: inAdminContext ? "관리자 홈" : "추모관", path: homePath },
  ];

  const renderAccountInfo = () => (
    <div style={styles.subPanel}>
      <dl style={styles.subGridAccount}>
        {infoRows.map(({ label, value, note, isPlanBadge, tone }) => {
          const t = SHORTCUT_TONES[tone % SHORTCUT_TONES.length];
          return (
            <div
              key={label}
              style={{
                ...styles.subCell,
                background: t.bg,
                borderColor: t.border,
              }}
            >
              <dt style={{ ...styles.infoLabel, color: t.color }}>{label}</dt>
              <dd style={styles.infoDd}>
                {isPlanBadge ? (
                  <PlanBadge badge={gradeBadge} onClick={goPricing} size="sm" />
                ) : (
                  <>
                    <span style={{ ...styles.infoValue, color: t.color }}>{value}</span>
                    {note && (
                      <span style={{ display: "block", marginTop: 6, fontSize: 12, color: "var(--eruso-ink-500, #6B7280)", lineHeight: 1.55 }}>
                        {note}
                      </span>
                    )}
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );

  const renderShortcuts = () => (
    <div style={styles.subPanel}>
      <div style={styles.shortcutGrid}>
        {historyItems.map(({ label, path }, idx) => {
          const t = SHORTCUT_TONES[(idx + 2) % SHORTCUT_TONES.length];
          return (
            <button
              key={label}
              type="button"
              onClick={() => navigate(path)}
              className="mypage-btn mypage-shortcut-btn"
              style={{
                ...styles.shortcutBtn,
                background: t.bg,
                borderColor: t.border,
                color: t.color,
                ["--mypage-hover-bg"]: t.hover,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderHero = () => (
    <div style={styles.hero}>
      <div style={{
        position: "absolute",
        inset: 0,
        backgroundImage: "url(/assets/bg-bokeh-candles.jpg)",
        backgroundSize: "cover",
        backgroundPosition: "center",
        opacity: 0.16,
        mixBlendMode: "screen",
      }} />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={styles.avatarRing}>
          <div style={styles.avatar}>
            <span style={styles.avatarText}>{initial}</span>
          </div>
        </div>
        <p style={styles.heroName}>{displayName}</p>
        {!inAdminContext ? (
          <PlanBadge badge={gradeBadge} onClick={goPricing} />
        ) : (
          <span style={styles.heroRole}>관리자</span>
        )}
      </div>
    </div>
  );

  const renderBody = () => (
    <div style={styles.body}>
      <div style={{ ...styles.glassCard, ...styles.glassCardAccount }}>
        <p style={styles.cardLabel}>계정</p>
        {renderAccountInfo()}
      </div>

      <div style={{ ...styles.glassCard, ...styles.glassCardShortcut }}>
        <p style={styles.cardLabel}>바로가기</p>
        {renderShortcuts()}
      </div>

      <div style={styles.actionRow}>
        <button type="button" className="mypage-btn mypage-btn-primary" style={styles.btnPrimary} onClick={goHome}>
          홈
        </button>
        {inAdminContext && (
          <button type="button" className="mypage-btn mypage-btn-ghost" style={styles.btnGhost} onClick={() => navigate("/admin/home")}>
            CMS
          </button>
        )}
        <button type="button" className="mypage-btn mypage-btn-logout" style={styles.btnLogout} onClick={handleLogout}>
          로그아웃
        </button>
      </div>
    </div>
  );

  if (inAdminContext) {
    return (
      <main className="user-site-page mypage-page" style={styles.root}>
        <MyPageStyles />
        <AppBackHomeNav
          title="마이페이지"
          homePath={homePath}
          onBack={handleBack}
        />
        <div style={{ padding: "8px 20px 0" }}>
          <AppBreadcrumb variant="user" />
        </div>
        {renderHero()}
        {renderBody()}
      </main>
    );
  }

  return (
    <UserSiteChrome activeKey="mypage" homePath={homePath} showBreadcrumb className="mypage-page">
      <MyPageStyles />
      {renderHero()}
      {renderBody()}
    </UserSiteChrome>
  );
}

const styles = {
  root: {
    minHeight: "100vh",
    background: "var(--eruso-cream-50)",
    overflowX: "clip",
  },
  hero: {
    background: "var(--eruso-gradient-navy)",
    padding: "36px 20px 48px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    position: "relative",
    overflow: "hidden",
  },
  avatarRing: {
    width: 88,
    height: 88,
    borderRadius: "50%",
    border: "2px solid var(--eruso-gold-600)",
    background: "rgba(255,255,255,0.12)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: "50%",
    background: "rgba(199,166,91,0.22)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 28,
    fontWeight: 700,
    color: "var(--eruso-gold-600)",
  },
  heroName: {
    margin: "0 0 10px",
    fontSize: 22,
    fontWeight: 700,
    color: "var(--eruso-cream-100)",
  },
  heroRole: {
    margin: 0,
    fontSize: 13,
    fontWeight: 600,
    color: "var(--eruso-gold-500)",
  },
  body: {
    maxWidth: 560,
    width: "100%",
    margin: "-28px auto 0",
    borderRadius: "24px 24px 0 0",
    background: "var(--eruso-cream-50)",
    padding: "28px 16px 48px",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  glassCard: {
    borderRadius: 2,
    border: "1px solid var(--eruso-glass-border)",
    padding: 18,
    boxSizing: "border-box",
    overflow: "hidden",
  },
  glassCardAccount: {
    background: "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(248,244,236,0.95) 100%)",
    borderTop: "3px solid var(--eruso-gold-600)",
  },
  glassCardShortcut: {
    background: "linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(240,246,252,0.92) 100%)",
    borderTop: "3px solid var(--eruso-navy-700)",
  },
  cardLabel: {
    margin: "0 0 10px",
    fontSize: 12,
    fontWeight: 700,
    color: "var(--eruso-gold-600)",
    letterSpacing: "0.06em",
    textAlign: "center",
  },
  subPanel: {
    border: "1.5px solid rgba(31,53,86,0.16)",
    borderRadius: 2,
    background: "rgba(255,255,255,0.72)",
    padding: 10,
    boxSizing: "border-box",
  },
  subGridAccount: {
    margin: 0,
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 10,
  },
  subCell: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 72,
    padding: "12px 10px",
    border: "1.5px solid rgba(31,53,86,0.12)",
    borderRadius: 2,
    textAlign: "center",
    boxSizing: "border-box",
  },
  infoLabel: {
    margin: 0,
    fontSize: 12,
    fontWeight: 700,
  },
  infoDd: {
    margin: 0,
    width: "100%",
    minWidth: 0,
    display: "flex",
    justifyContent: "center",
  },
  infoValue: {
    fontSize: 15,
    fontWeight: 700,
    maxWidth: "100%",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },
  shortcutGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 10,
  },
  shortcutBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    padding: "12px 10px",
    borderRadius: 2,
    border: "1.5px solid rgba(31,53,86,0.14)",
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
    textAlign: "center",
    boxShadow: "0 1px 4px rgba(31,53,86,0.08)",
    lineHeight: 1.35,
    wordBreak: "keep-all",
    fontFamily: "inherit",
  },
  actionRow: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 4,
  },
  btnPrimary: {
    minWidth: 120,
    height: 44,
    padding: "0 20px",
    background: "var(--eruso-gradient-navy)",
    color: "var(--eruso-cream-50)",
    border: "none",
    borderRadius: 2,
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 2px 8px rgba(31,53,86,0.2)",
  },
  btnGhost: {
    minWidth: 100,
    height: 44,
    padding: "0 18px",
    background: "#fff",
    color: "var(--eruso-navy-700)",
    border: "1.5px solid var(--eruso-navy-300)",
    borderRadius: 2,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  btnLogout: {
    minWidth: 120,
    height: 44,
    padding: "0 20px",
    background: "var(--eruso-danger-bg)",
    color: "var(--eruso-danger)",
    border: "1.5px solid var(--eruso-danger-border)",
    borderRadius: 2,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
};

export default MyPage;
