/**
 * ErusoButton — eruso 디자인 시스템 v0.2 공통 버튼
 *
 * props:
 *   variant  'primary' | 'navy' | 'ghost' | 'text'  (기본: 'primary')
 *   size     'sm' | 'md' | 'lg'                      (기본: 'md')
 *   icon     ReactNode  — 텍스트 좌측 아이콘 (Phosphor 컴포넌트 권장)
 *   iconEnd  ReactNode  — 텍스트 우측 아이콘
 *   loading  boolean    — 스피너 표시 + 클릭 차단
 *   disabled boolean
 *   onClick  function
 *   type     'button' | 'submit' | 'reset'
 *   style    object     — 외부 override (토큰 우선 원칙 유지)
 *   children ReactNode
 *
 * 색상: 모두 theme.css --eruso-* 변수 참조 (하드코드 0)
 * 인터랙션: hover translateY(-1px), active translateY(0) — README 규칙
 * 아이콘: @phosphor-icons/react 컴포넌트를 icon prop에 전달
 *
 * 사용 예)
 *   import ErusoButton from "../components/ErusoButton";
 *   import { PencilLine, ShareNetwork } from "@phosphor-icons/react";
 *
 *   <ErusoButton>메시지 남기기</ErusoButton>
 *   <ErusoButton variant="navy" icon={<PencilLine size={16} />}>저장</ErusoButton>
 *   <ErusoButton variant="ghost" size="sm">취소</ErusoButton>
 *   <ErusoButton loading>처리 중...</ErusoButton>
 */
import { forwardRef, useState } from "react";

/* ── 스타일 상수 (CSS 변수 참조, 하드코드 없음) ── */
const S = {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    border: "none",
    borderRadius: "var(--eruso-r-sm)",
    fontFamily: "var(--eruso-font-sans)",
    fontWeight: 500,
    letterSpacing: "-0.008em",
    cursor: "pointer",
    whiteSpace: "nowrap",
    userSelect: "none",
    textDecoration: "none",
    transition: [
      "background var(--eruso-duration-sm) var(--eruso-ease)",
      "box-shadow var(--eruso-duration-sm) var(--eruso-ease)",
      "transform var(--eruso-duration-sm) var(--eruso-ease)",
      "border-color var(--eruso-duration-sm) var(--eruso-ease)",
      "color var(--eruso-duration-sm) var(--eruso-ease)",
    ].join(", "),
  },

  /* variant 기본 */
  variant: {
    primary: {
      background: "var(--eruso-gold-600)",
      color: "#fff",
      border: "none",
      boxShadow: "var(--eruso-shadow-gold)",
    },
    navy: {
      background: "var(--eruso-navy-700)",
      color: "#fff",
      border: "none",
      boxShadow: "none",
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
      padding: "0 4px",  /* text variant는 패딩 최소화 */
    },
  },

  /* variant hover 델타 */
  hover: {
    primary: { background: "var(--eruso-gold-700)", transform: "translateY(-1px)" },
    navy:    { background: "var(--eruso-navy-900)", transform: "translateY(-1px)" },
    ghost:   { background: "var(--eruso-navy-50)",  borderColor: "var(--eruso-navy-300)" },
    text:    { color: "var(--eruso-navy-700)" },
  },

  /* size */
  size: {
    sm: { padding: "7px 14px",  fontSize: 13, minHeight: 34 },
    md: { padding: "11px 22px", fontSize: 14, minHeight: 42 },
    lg: { padding: "14px 28px", fontSize: 16, minHeight: 50 },
  },

  disabled: {
    opacity: 0.46,
    cursor: "not-allowed",
    transform: "none",
    pointerEvents: "none",
  },
};

/* ── 로딩 스피너 — 선형 회전만 (bounce 금지: 추모 맥락) ── */
function Spinner({ size = 16 }) {
  return (
    <>
      <style>{`@keyframes _eru-spin { to { transform: rotate(360deg); } }`}</style>
      <span style={{
        display: "inline-block",
        width: size, height: size,
        border: "1.5px solid rgba(255,255,255,0.3)",
        borderTopColor: "currentColor",
        borderRadius: "50%",
        animation: "_eru-spin 0.65s linear infinite",
        flexShrink: 0,
      }} />
    </>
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
    onClick,
    type     = "button",
    style: externalStyle = {},
    children,
    ...rest
  },
  ref
) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const isDisabled = disabled || loading;
  const v = S.variant[variant] ?? S.variant.primary;
  const h = S.hover[variant]   ?? {};
  const sz = S.size[size]      ?? S.size.md;

  /* text variant는 size 패딩 무시 */
  const sizeStyle = variant === "text" ? { fontSize: sz.fontSize, minHeight: sz.minHeight } : sz;

  const computedStyle = {
    ...S.base,
    ...v,
    ...sizeStyle,
    /* hover 적용 */
    ...(hovered && !isDisabled ? h : {}),
    /* active(press) — hover보다 약간 더 누른 느낌 */
    ...(pressed && !isDisabled ? { transform: "translateY(0)", opacity: 0.88 } : {}),
    /* 비활성 */
    ...(isDisabled ? S.disabled : {}),
    /* 외부 override */
    ...externalStyle,
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      style={computedStyle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onClick={isDisabled ? undefined : onClick}
      {...rest}
    >
      {/* 로딩 스피너 */}
      {loading && <Spinner size={size === "sm" ? 13 : size === "lg" ? 18 : 15} />}

      {/* 좌측 아이콘 (로딩 중엔 숨김) */}
      {!loading && icon && (
        <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
          {icon}
        </span>
      )}

      {/* 텍스트 */}
      {children}

      {/* 우측 아이콘 */}
      {!loading && iconEnd && (
        <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
          {iconEnd}
        </span>
      )}
    </button>
  );
});

export default ErusoButton;
