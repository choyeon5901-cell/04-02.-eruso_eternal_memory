/**
 * ErusoGoldDivider — eruso 디자인 시스템 v0.2 골드 구분선
 *
 * 섹션 사이, 카드 헤더 아래, 오버라인 아래 등에 사용하는
 * 좌→우 페이드 골드 수평 구분선.
 *
 * props:
 *   width    string|number  — 선 너비 (기본: "100%". 숫자면 px)
 *   center   boolean        — 가운데 정렬 그라디언트 (양쪽 페이드, 기본: false → 좌측 시작)
 *   opacity  number         — 전체 불투명도 0~1 (기본: 1)
 *   margin   string         — 상하 마진 (기본: undefined)
 *   style    object
 *
 * 사용 예)
 *   <ErusoGoldDivider />                      — 전체 너비, 좌→투명
 *   <ErusoGoldDivider width={60} />            — 60px 고정
 *   <ErusoGoldDivider center margin="24px 0" /> — 양쪽 페이드, 마진 적용
 *   <ErusoGoldDivider opacity={0.4} />         — 흐리게
 */
export default function ErusoGoldDivider({
  width   = "100%",
  center  = false,
  opacity = 1,
  margin,
  style   = {},
}) {
  const gradient = center
    ? "linear-gradient(90deg, transparent 0%, var(--eruso-gold-600) 50%, transparent 100%)"
    : "linear-gradient(90deg, var(--eruso-gold-600) 0%, transparent 100%)";

  return (
    <div style={{
      width:      typeof width === "number" ? `${width}px` : width,
      height:     1,
      background: gradient,
      opacity,
      flexShrink: 0,
      ...(margin ? { margin } : {}),
      ...style,
    }} />
  );
}
