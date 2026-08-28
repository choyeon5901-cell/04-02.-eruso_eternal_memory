/**
 * IrusoLogo — 이루소 브랜드 로고 컴포넌트
 *
 * 로고 모드 우선순위:
 *   1. props.mode (직접 지정)
 *   2. REACT_APP_ENTITY_TYPE 환경변수
 *   3. 기본값 'personal'
 *
 * mode: 'personal' → logo-iruso-personal.png  (개인 운영 단계)
 * mode: 'corporate' → logo-iruso-corporate.png (법인 전환 후)
 *
 * light: true → 밝은 배경에서 사용 (기본)
 *        false → 어두운 배경에서 사용 (CSS filter 반전)
 *
 * 사용 예)
 *   <IrusoLogo />                          — env 기준, height 44px
 *   <IrusoLogo height={56} />              — 크기 지정
 *   <IrusoLogo mode="corporate" />         — 강제 법인 로고
 *   <IrusoLogo light={false} />            — 다크 배경 (흰색 처리)
 *   <IrusoLogo light={false} height={48} /> — 네이비 NAV 배경 위
 *
 * 에셋 경로: /assets/logo-iruso-*.png (public/assets/ 에 있음)
 */

/* 환경변수에서 모드 읽기 */
const ENV_MODE = process.env.REACT_APP_ENTITY_TYPE || "personal";

export default function IrusoLogo({
  mode,
  height = 44,
  light  = true,
  style  = {},
  alt    = "이루소",
  className,
}) {
  const resolvedMode = mode || ENV_MODE;
  const src = resolvedMode === "corporate"
    ? "/assets/logo-iruso-corporate.png"
    : "/assets/logo-iruso-personal.png";

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={{
        height,
        width: "auto",
        objectFit: "contain",
        display: "inline-block",
        verticalAlign: "middle",
        /* 다크 배경 → 흰색으로 반전 */
        filter: light ? "none" : "brightness(0) invert(1) opacity(0.92)",
        transition: "filter var(--eruso-duration-sm) var(--eruso-ease)",
        ...style,
      }}
    />
  );
}
