/**
 * ErusoButton — eruso 디자인 시스템 v0.2 기본 버튼
 *
 * variant:  'primary' | 'navy' | 'ghost' | 'text'
 * size:     'sm' | 'md' | 'lg'
 * icon:     ReactNode (선택, 텍스트 좌측)
 * iconEnd:  ReactNode (선택, 텍스트 우측)
 * loading:  boolean
 * disabled: boolean
 *
 * 색상 참조: theme.css --eruso-* 변수 (하드코드 금지)
 *
 * 사용 예)
 *   <ErusoButton>메시지 남기기</ErusoButton>
 *   <ErusoButton variant="navy" size="sm">저장</ErusoButton>
 *   <ErusoButton variant="ghost" icon={<ShareIcon/>}>공유하기</ErusoButton>
 *   <ErusoButton loading>처리 중...</ErusoButton>
 */

import { forwardRef, useState } from "react";

/* ── 스타일 토큰 (CSS 변수 참조, 하드코드 없음) ── */
const BASE = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  border: "none",
  borderRadius: "var(--eruso-r-sm)",        /* 8px */
  fontFamily: "var(--eruso-font-sans)",
  fontWeight: 500,
  letterSpacing: "-0.008em",
  cursor: "pointer",
  textDecoration: "none",
  whiteSpace: "nowrap",
  userSelect: "none",
  transition: [
    "background var(--eruso-duration-sm) var(--eruso-ease)",
    "box-shadow var(--eruso-duration-sm) var(--eruso-ease)",
    "transform var(--eruso-duration-sm) var(--eruso-ease)",
    "opacity var(--eruso-duration-sm) var(--eruso-ease)",
  ].join(", "),
};

/* variant별 기본 스타일 */
const VARIANT_STYLE = {
  primary: {
    background: "var(--eruso-gold-600)",
    color: "#fff",
    boxShadow: "var(--eruso-shadow-gold)",
    border: "none",
  },
  navy: {
    background: "var(--eruso-navy-700)",
    color: "#fff",
    boxShadow: "none",
    border: "none",
  },
  ghost: {
    background: "transparent",
    color: "var(--eruso-navy-700)",
    border: "1px solid var(--eruso-navy-100)",
    boxShadow: "none",
  },
  text: {
    background: "transparent",
    color: "var(--eruso-ink-500)",
    border: "none",
    boxShadow: "none",
  },
};

/* variant별 hover 스타일 */
const VARIANT_HOVER = {
  primary: { background: "var(--eruso-gold-700)", transform: "translateY(-1px)" },
  navy:    { background: "var(--eruso-navy-900)", transform: "translateY(-1px)" },
  ghost:   { background: "var(--eruso-navy-50)",  borderColor: "var(--eruso-navy-300)" },
  text:    { color: "var(--eruso-navy-700)" },
};

/* size별 패딩·폰트 */
const SIZE_STYLE = {
  sm: { padding: "8px 14px",  fontSize: 13, minHeight: 34 },
  md: { padding: "11px 22px", fontSize: 15, minHeight: 42 },
  lg: { padding: "14px 28px", fontSize: 16, minHeight: 50 },
};

/* ── 로딩 스피너 (추모 맥락 — 펄스형, bounce 금지) ── */
function Spinner() {
  return (
    <span style={{
      display: "inline-block",
      width: "1em", height: "1em",
      border: "2px solid rgba(255,255,255,0.35)",
      borderTopColor: "#fff",
      borderRadius: "50%",
      animation: "eruso-spin 0.7s linear infinite",
      flexShrink: 0,
    }} />
  );
}

/* ── 메인 컴포넌트 ── */
const ErusoButton = forwardRef(function ErusoButton(
  {
    variant  = "primary",
    size     = "md",
    icon,
    iconEnd,
    loading  = false,
    disabled = false,
    style    = {},
    children,
    onClick,
    type     = "button",
    as: Tag  = "button",
    ...rest
  },
  ref
) {
  const [hovered, setHovered] = useState(false);

  const isDisabled = disabled || loading;

  const computedStyle = {
    ...BASE,
    ...VARIANT_STYLE[variant] ?? VARIANT_STYLE.primary,
    ...SIZE_STYLE[size]       ?? SIZE_STYLE.md,
    /* hover 상태 */
    ...(hovered && !isDisabled ? VARIANT_HOVER[variant] : {}),
    /* 비활성 상태 */
    ...(isDisabled ? {
      opacity: 0.48,
      cursor: "not-allowed",
      transform: "none",
      pointerEvents: "none",
    } : {}),
    /* 외부 style prop 오버라이드 */
    ...style,
  };

  return (
    <>
      {/* 스피너 keyframe (전역 1회) */}
      <style>{`
        @keyframes eruso-spin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      <Tag
        ref={ref}
        type={Tag === "button" ? type : undefined}
        disabled={Tag === "button" ? isDisabled : undefined}
        style={computedStyle}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onMouseDown={e => { e.currentTarget.style.transform = "translateY(0)"; }}
        onMouseUp={e => {
          if (hovered && !isDisabled) {
            e.currentTarget.style.transform = VARIANT_HOVER[variant]?.transform || "";
          }
        }}
        onClick={isDisabled ? undefined : onClick}
        {...rest}
      >
        {loading && <Spinner />}
        {!loading && icon && <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>{icon}</span>}
        {children && <span>{children}</span>}
        {!loading && iconEnd && <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>{iconEnd}</span>}
      </Tag>
    </>
  );
});

export default ErusoButton;
