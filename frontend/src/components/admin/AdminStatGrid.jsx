/**
 * AdminStatGrid / AdminStatTile — KPI tiles (flat, no glass)
 */
export function AdminStatTile({
  label,
  value,
  accent,
  className = "",
  style,
  children,
  ...rest
}) {
  const classes = ["admin-stat-tile", className].filter(Boolean).join(" ");
  const tileStyle = accent
    ? { borderTopColor: accent, ...style }
    : style;

  return (
    <div className={classes} style={tileStyle} {...rest}>
      <div className="admin-stat-tile__label">{label}</div>
      <div className="admin-stat-tile__value">{value}</div>
      {children}
    </div>
  );
}

export default function AdminStatGrid({
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-stat-grid", className].filter(Boolean).join(" ");
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
