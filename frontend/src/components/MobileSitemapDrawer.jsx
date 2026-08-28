import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

/** 메뉴 타일 픽토그램 — Phosphor regular stroke 통일 */
export const SITEMAP_ICON_SIZE = 22;
export const SITEMAP_ICON_PROPS = { size: SITEMAP_ICON_SIZE, weight: "regular" };

export function SitemapIcon({ Icon, ...rest }) {
  if (!Icon) return null;
  return <Icon {...SITEMAP_ICON_PROPS} {...rest} />;
}

/**
 * 모바일 사이트맵 드로어 (포털 없음)
 *
 * body createPortal + 잔여 DOM 강제 제거가
 * “추모관 나갔다 다시 들어오면 메뉴 클릭 불가”를 유발했음.
 * 페이지 트리 안에서 fixed 로만 렌더해 이탈 시 함께 언마운트되게 함.
 */
export default function MobileSitemapDrawer({
  open,
  onClose,
  title = "메뉴",
  subtitle = "",
  items = [],
  footerItems = [],
}) {
  const navigate = useNavigate();

  const [openGroupId, setOpenGroupId] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const activeGroup = items.find(
      (item) =>
        item?.type === "group" &&
        Array.isArray(item.items) &&
        item.items.some((child) => child.active)
    );
    setOpenGroupId(activeGroup?.id || items.find((item) => item?.type === "group")?.id || null);
    // 열릴 때만 현재 페이지 그룹을 펼침
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 열렸을 때만 배경 스크롤 잠금 (position:fixed 미사용 — 점프/재진입 이슈 방지)
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const selectItem = (item) => {
    if (item?.disabled) return;

    const to = item.to;
    const delta = item.delta;
    const action = item.onClick;

    try {
      if (typeof action === "function") action();
      else if (to != null && to !== "") navigate(String(to));
      else if (delta != null) navigate(delta);
    } catch (err) {
      console.error("[MobileSitemapDrawer]", err);
    }

    // 액션 직후 닫기 (동기) — 타이머/포털 경합 제거
    if (item.closeOnClick !== false) onClose?.();
  };

  const renderTile = (item) => {
    const active = !!item.active;
    const inverted = item.variant === "inverted" || item.inverted;
    const fullWidth = item.variant === "full" || item.fullWidth;
    const badge = Number(item.badge || 0);
    const badgeText = badge > 99 ? "99+" : String(badge);
    return (
      <button
        key={item.id || item.label}
        type="button"
        disabled={!!item.disabled}
        className={`mobile-sitemap-tile${active ? " is-active" : ""}${inverted ? " is-inverted" : ""}${fullWidth ? " is-full" : ""}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          selectItem(item);
        }}
        style={{
          ...tileBase,
          ...(active ? tileActive : null),
          ...(inverted ? tileInverted : null),
          ...(fullWidth
            ? {
                gridColumn: "1 / -1",
                flexDirection: "row",
                gap: 10,
                minHeight: 52,
                padding: "14px 16px",
              }
            : null),
          opacity: item.disabled ? 0.45 : 1,
          position: "relative",
        }}
      >
        <span
          className="mobile-sitemap-tile-icon"
          style={{
            ...tileIcon,
            position: "relative",
            color: inverted ? "#F7F1E6" : tileIcon.color,
          }}
          aria-hidden
        >
          {item.icon}
          {badge > 0 && (
            <span style={tileBadge}>{badgeText}</span>
          )}
        </span>
        <span
          className="mobile-sitemap-tile-label"
          style={{
            ...tileLabel,
            color: inverted ? "#F7F1E6" : tileLabel.color,
            ...(fullWidth ? { textAlign: "left", flex: 1 } : null),
          }}
        >
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <div
      className="mobile-sitemap-drawer"
      style={overlay}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="mobile-sitemap-panel"
        style={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={panelHead}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={panelTitle}>{title}</div>
            {subtitle ? <div style={panelSub}>{subtitle}</div> : null}
          </div>
          <button
            type="button"
            aria-label="닫기"
            style={closeBtn}
            onClick={(e) => {
              e.stopPropagation();
              onClose?.();
            }}
          >
            ✕
          </button>
        </div>

        <div style={grid}>
          {items.map((item) => {
            if (item?.type === "group" && Array.isArray(item.items)) {
              const expanded = openGroupId === item.id;
              const hasActive = item.items.some((child) => child.active);
              return (
                <div key={item.id || item.label} style={{ gridColumn: "1 / -1" }}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setOpenGroupId((prev) => (prev === item.id ? null : item.id));
                    }}
                    style={{
                      ...groupToggle,
                      ...(hasActive ? groupToggleActive : null),
                    }}
                  >
                    <span>{item.label}</span>
                    <span
                      aria-hidden
                      style={{
                        transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
                        transition: "transform 0.15s",
                        fontSize: 12,
                      }}
                    >
                      ▸
                    </span>
                  </button>
                  {expanded ? (
                    <div style={nestedGrid}>{item.items.map(renderTile)}</div>
                  ) : null}
                </div>
              );
            }
            if (item?.type === "group") {
              return (
                <div
                  key={item.id || item.label}
                  style={groupLabel}
                  role="presentation"
                >
                  {item.label}
                </div>
              );
            }
            return renderTile(item);
          })}
        </div>

        {footerItems.length > 0 ? (
          <>
            <div style={divider} />
            <div style={grid}>{footerItems.map(renderTile)}</div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function HamburgerButton({ onClick, label = "메뉴", badgeCount = 0 }) {
  const count = Number(badgeCount) || 0;
  const badgeText = count > 99 ? "99+" : String(count);
  return (
    <button
      type="button"
      aria-label={count > 0 ? `${label}, 알림 ${count}건` : label}
      className="mobile-sitemap-hamburger"
      style={{ ...burgerBtn, position: "relative" }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick?.(e);
      }}
    >
      <span style={burgerBar} />
      <span style={burgerBar} />
      <span style={burgerBar} />
      {count > 0 && (
        <span style={burgerBadge} aria-hidden>{badgeText}</span>
      )}
    </button>
  );
}

const overlay = {
  position: "fixed",
  inset: 0,
  zIndex: 100000,
  background: "rgba(15, 23, 42, 0.48)",
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "stretch",
  WebkitTapHighlightColor: "transparent",
  touchAction: "manipulation",
  pointerEvents: "auto",
};

const panel = {
  width: "100%",
  maxHeight: "min(88vh, 720px)",
  overflowY: "auto",
  WebkitOverflowScrolling: "touch",
  overscrollBehavior: "contain",
  background: "#FAF8F5",
  borderTopLeftRadius: 16,
  borderTopRightRadius: 16,
  padding: "16px 14px calc(20px + env(safe-area-inset-bottom, 0px))",
  boxSizing: "border-box",
  touchAction: "manipulation",
  pointerEvents: "auto",
};

const panelHead = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  marginBottom: 14,
};

const panelTitle = {
  fontSize: 17,
  fontWeight: 800,
  color: "#1F3556",
  lineHeight: 1.3,
  wordBreak: "keep-all",
};

const panelSub = {
  marginTop: 3,
  fontSize: 12,
  color: "#6B7280",
  lineHeight: 1.4,
  wordBreak: "keep-all",
};

const closeBtn = {
  width: 36,
  height: 36,
  borderRadius: 2,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "#E5E7EB",
  background: "#fff",
  color: "#6B7280",
  fontSize: 16,
  cursor: "pointer",
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  touchAction: "manipulation",
};

const grid = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 8,
};

const groupLabel = {
  gridColumn: "1 / -1",
  margin: "6px 0 0",
  padding: "8px 4px 2px",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  color: "#6B7280",
  wordBreak: "keep-all",
};

const groupToggle = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  margin: "4px 0 6px",
  padding: "12px 14px",
  borderRadius: 2,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "rgba(31,53,86,0.12)",
  background: "#fff",
  color: "#1F3556",
  fontSize: 13,
  fontWeight: 700,
  fontFamily: "inherit",
  textAlign: "left",
  wordBreak: "keep-all",
  cursor: "pointer",
};

const groupToggleActive = {
  borderColor: "rgba(199,166,91,0.65)",
  background: "rgba(199,166,91,0.12)",
};

const nestedGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 8,
  marginBottom: 8,
};

const tileBase = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  minHeight: 84,
  padding: "12px 6px",
  borderRadius: 2,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "rgba(31,53,86,0.10)",
  background: "#fff",
  cursor: "pointer",
  boxSizing: "border-box",
  width: "100%",
  margin: 0,
  appearance: "none",
  WebkitAppearance: "none",
  touchAction: "manipulation",
  pointerEvents: "auto",
  WebkitTapHighlightColor: "transparent",
  position: "relative",
  zIndex: 1,
  fontFamily: "inherit",
};

const tileActive = {
  borderColor: "rgba(199,166,91,0.65)",
  background: "rgba(199,166,91,0.14)",
};

/** 메인(홈) 등 — 배경/글자 반전 */
const tileInverted = {
  background: "#1F3556",
  borderColor: "#1F3556",
  color: "#F7F1E6",
};

const tileIcon = {
  fontSize: 22,
  lineHeight: 1,
  color: "#304D73",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  height: 28,
  pointerEvents: "none",
};

const tileLabel = {
  fontSize: 12,
  fontWeight: 700,
  color: "#1F3556",
  textAlign: "center",
  lineHeight: 1.25,
  wordBreak: "keep-all",
  whiteSpace: "normal",
  maxWidth: "100%",
  pointerEvents: "none",
};

const divider = {
  height: 1,
  background: "rgba(31,53,86,0.08)",
  margin: "14px 0",
};

const burgerBtn = {
  width: 40,
  height: 40,
  borderRadius: 2,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: "rgba(255,255,255,0.35)",
  background: "#fff",
  display: "inline-flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
  cursor: "pointer",
  padding: 0,
  flexShrink: 0,
  boxSizing: "border-box",
  touchAction: "manipulation",
};

const burgerBar = {
  display: "block",
  width: 18,
  height: 2,
  borderRadius: 1,
  background: "#1F3556",
  pointerEvents: "none",
};

const badgePill = {
  position: "absolute",
  top: -6,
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
};

const tileBadge = {
  ...badgePill,
  top: -4,
  right: -8,
};

const burgerBadge = {
  ...badgePill,
  top: -4,
  right: -4,
};
