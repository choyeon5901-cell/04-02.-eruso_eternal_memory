/**
 * ErusoChip — eruso 디자인 시스템 v0.2 선택형 칩/배지
 *
 * props:
 *   active    boolean   — 활성 상태 (라벤더 배경)
 *   variant   'filter' | 'badge' | 'status'
 *             filter: 필터 선택 (클릭형, 활성/비활성)
 *             badge:  읽기 전용 태그 (클릭 없음)
 *             status: 상태 표시 (색상 dot 포함)
 *   color     'lavender'(기본) | 'gold' | 'navy' | 'sage' | 'rose' | 'cyan'
 *             — active 상태에서 적용할 색상 계열
 *   dot       boolean   — status variant에서 색상 점 표시
 *   onClick   function
 *   style     object
 *   children  ReactNode
 *
 * 사용 예)
 *   <ErusoChip active onClick={...}>전체</ErusoChip>
 *   <ErusoChip onClick={...}>이미지</ErusoChip>
 *   <ErusoChip variant="badge" color="gold">프리미엄</ErusoChip>
 *   <ErusoChip variant="status" dot color="sage">운영 중</ErusoChip>
 */
import { useState } from "react";

/* 색상 계열별 active 토큰 */
const COLOR_MAP = {
  lavender: {
    bg:     "var(--eruso-lavender-500)",
    color:  "#fff",
    shadow: "0 4px 14px rgba(166,142,199,0.32)",
    dot:    "var(--eruso-lavender-500)",
  },
  gold: {
    bg:     "var(--eruso-gold-600)",
    color:  "#fff",
    shadow: "var(--eruso-shadow-gold)",
    dot:    "var(--eruso-gold-600)",
  },
  navy: {
    bg:     "var(--eruso-navy-700)",
    color:  "#fff",
    shadow: "none",
    dot:    "var(--eruso-navy-700)",
  },
  sage: {
    bg:     "var(--eruso-sage-500)",
    color:  "#fff",
    shadow: "0 4px 12px rgba(126,158,122,0.30)",
    dot:    "var(--eruso-sage-500)",
  },
  rose: {
    bg:     "var(--eruso-rose-500)",
    color:  "#fff",
    shadow: "0 4px 12px rgba(196,130,120,0.30)",
    dot:    "var(--eruso-rose-500)",
  },
  cyan: {
    bg:     "var(--eruso-cyan-500)",
    color:  "#fff",
    shadow: "0 4px 12px rgba(32,191,238,0.28)",
    dot:    "var(--eruso-cyan-500)",
  },
};

const S = {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 13,
    fontWeight: 500,
    letterSpacing: "-0.008em",
    borderRadius: "var(--eruso-r-full)",
    border: "1px solid var(--eruso-ink-200)",
    background: "#fff",
    color: "var(--eruso-ink-600)",
    cursor: "pointer",
    boxShadow: "none",
    transition: "all var(--eruso-duration-sm) var(--eruso-ease)",
    userSelect: "none",
    lineHeight: 1,
  },

  /* variant별 패딩 */
  filter: { padding: "9px 16px" },
  badge:  { padding: "5px 10px", fontSize: 12, cursor: "default" },
  status: { padding: "6px 12px", fontSize: 12, cursor: "default" },

  /* hover (filter variant만) */
  filterHover: {
    background: "var(--eruso-cream-100)",
    borderColor: "var(--eruso-ink-300)",
  },
};

export default function ErusoChip({
  active   = false,
  variant  = "filter",
  color    = "lavender",
  dot      = false,
  onClick,
  style    = {},
  children,
  ...rest
}) {
  const [hovered, setHovered] = useState(false);
  const c = COLOR_MAP[color] ?? COLOR_MAP.lavender;
  const isClickable = variant === "filter" && !!onClick;

  const activeStyle = active
    ? { background: c.bg, color: c.color, border: "none", boxShadow: c.shadow }
    : {};

  const hoverStyle = hovered && !active && isClickable ? S.filterHover : {};

  return (
    <button
      style={{
        ...S.base,
        ...S[variant],
        ...activeStyle,
        ...hoverStyle,
        cursor: isClickable ? "pointer" : "default",
        ...style,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={isClickable ? onClick : undefined}
      disabled={!isClickable}
      {...rest}
    >
      {(variant === "status" || dot) && (
        <span style={{
          width: 7, height: 7,
          borderRadius: "50%",
          background: active ? "rgba(255,255,255,0.85)" : c.dot,
          flexShrink: 0,
        }} />
      )}
      {children}
    </button>
  );
}
