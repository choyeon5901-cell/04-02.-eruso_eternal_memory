/**
 * AdminIconLabel — 관리자 UI 인라인 픽토그램 + 텍스트
 */
export const ADMIN_ICON_SIZE = 16;
export const ADMIN_ICON_PROPS = { size: ADMIN_ICON_SIZE, weight: "regular" };

export default function AdminIconLabel({
  Icon,
  children,
  gap = 6,
  style,
  iconProps,
  ...rest
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap,
        verticalAlign: "middle",
        lineHeight: 1.35,
        ...style,
      }}
      {...rest}
    >
      {Icon ? <Icon {...ADMIN_ICON_PROPS} {...iconProps} aria-hidden /> : null}
      {children}
    </span>
  );
}
