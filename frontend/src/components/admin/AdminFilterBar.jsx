/**
 * AdminFilterBar — search condition grid + centered actions
 */
export default function AdminFilterBar({
  onSubmit,
  actions,
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-filter-form", "admin-filter-form--inline-actions", className].filter(Boolean).join(" ");

  return (
    <form className={classes} onSubmit={onSubmit} {...rest}>
      {children}
      {actions ? (
        <div className="admin-filter-actions">{actions}</div>
      ) : null}
    </form>
  );
}
