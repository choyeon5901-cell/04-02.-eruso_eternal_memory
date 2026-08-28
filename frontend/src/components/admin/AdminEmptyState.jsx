/**
 * AdminEmptyState — centered empty results
 */
export default function AdminEmptyState({
  title = "조회 결과가 없습니다",
  desc,
  action,
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-empty", className].filter(Boolean).join(" ");

  return (
    <div className={classes} {...rest}>
      {title ? <p className="admin-empty__title">{title}</p> : null}
      {desc ? <p className="admin-empty__desc">{desc}</p> : null}
      {children}
      {action ? <div>{action}</div> : null}
    </div>
  );
}
