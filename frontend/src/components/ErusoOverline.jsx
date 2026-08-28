/**
 * ErusoOverline — eruso 디자인 시스템 v0.2 섹션 레이블
 *
 * 영문 대문자 + 넓은 자간으로 섹션 제목 위에 놓는 작은 분류 레이블.
 * 선택적으로 아래 골드 구분선(GoldDivider)을 붙일 수 있습니다.
 *
 * props:
 *   color     CSS 색상값 (기본: var(--eruso-gold-700))
 *   divider   boolean — 아래 골드 구분선 표시 (기본: false)
 *   spacing   number  — 구분선과 다음 요소 사이 gap (기본: 12)
 *   style     object
 *   children  string | ReactNode
 *
 * 사용 예)
 *   <ErusoOverline>Memorial Actions</ErusoOverline>
 *   <ErusoOverline divider>My Memorial</ErusoOverline>
 *   <ErusoOverline color="var(--eruso-navy-500)">Admin</ErusoOverline>
 */
export default function ErusoOverline({
  color   = "var(--eruso-gold-700)",
  divider = false,
  spacing = 12,
  style   = {},
  children,
  ...rest
}) {
  return (
    <div style={{ display: "inline-flex", flexDirection: "column", gap: divider ? 8 : 0, ...style }} {...rest}>
      <span style={{
        fontFamily:    "var(--eruso-font-sans)",
        fontSize:      11,
        fontWeight:    500,
        letterSpacing: "0.20em",
        textTransform: "uppercase",
        color,
        lineHeight:    1,
      }}>
        {children}
      </span>

      {divider && (
        <div style={{
          width: 48,
          height: 1,
          background: "linear-gradient(90deg, var(--eruso-gold-600) 0%, transparent 100%)",
        }} />
      )}

      {divider && spacing > 0 && <div style={{ height: spacing - 8 }} />}
    </div>
  );
}
