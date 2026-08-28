/**
 * ErusoCard — eruso 디자인 시스템 v0.2 카드 컨테이너
 *
 * props:
 *   glass    boolean  — 글래스모피즘 (크림/백색 반투명, blur 20px)
 *   dark     boolean  — 다크 글래스 (네이비 반투명, 다크 배경 위)
 *   hover    boolean  — 마우스 진입 시 lift 효과 (translateY -4px + shadow 강화)
 *   onClick  function — 클릭 가능 카드 (pointer cursor)
 *   padding  string|number — 내부 여백 (기본 24px)
 *   style    object   — 외부 override
 *   children ReactNode
 *
 * 색상: 모두 var(--eruso-*) 토큰 참조
 *
 * 사용 예)
 *   import ErusoCard from "../components/ErusoCard";
 *
 *   <ErusoCard>일반 카드</ErusoCard>
 *   <ErusoCard glass>글래스 카드</ErusoCard>
 *   <ErusoCard hover onClick={() => navigate("/memorial/1")}>클릭형 카드</ErusoCard>
 *   <ErusoCard dark>다크 배경 위 카드</ErusoCard>
 */
import { useState } from "react";

const S = {
  base: {
    borderRadius: "var(--eruso-r-lg)",
    transition: [
      "box-shadow var(--eruso-duration-md) var(--eruso-ease)",
      "transform var(--eruso-duration-md) var(--eruso-ease)",
    ].join(", "),
  },

  default: {
    background: "#fff",
    border: "1px solid rgba(31,53,86,0.06)",
    boxShadow: "var(--eruso-shadow-md)",
  },

  glass: {
    background: "var(--eruso-glass-white)",
    backdropFilter: "blur(20px) saturate(140%)",
    WebkitBackdropFilter: "blur(20px) saturate(140%)",
    border: "1px solid var(--eruso-glass-border)",
    boxShadow: "var(--eruso-shadow-glass)",
  },

  dark: {
    background: "var(--eruso-glass-navy)",
    backdropFilter: "blur(16px) saturate(120%)",
    WebkitBackdropFilter: "blur(16px) saturate(120%)",
    border: "1px solid rgba(255,255,255,0.12)",
    boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
    color: "var(--eruso-cream-50)",
  },

  hoverLift: {
    transform: "translateY(-4px)",
    boxShadow: "var(--eruso-shadow-lg)",
  },
};

export default function ErusoCard({
  glass    = false,
  dark     = false,
  hover    = false,
  onClick,
  padding  = 24,
  style    = {},
  children,
  ...rest
}) {
  const [hovered, setHovered] = useState(false);
  const isClickable = !!onClick;

  const variant = dark ? S.dark : glass ? S.glass : S.default;

  const computedStyle = {
    ...S.base,
    ...variant,
    padding,
    cursor: isClickable ? "pointer" : "default",
    ...(hover && hovered && !dark ? S.hoverLift : {}),
    ...style,
  };

  return (
    <div
      style={computedStyle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
      {...rest}
    >
      {children}
    </div>
  );
}
