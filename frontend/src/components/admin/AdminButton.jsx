/**
 * AdminButton — S3 admin action button (flat, radius 6–8)
 * variant: primary | secondary | gold | ghost
 * size: md | lg
 */
export default function AdminButton({
  variant = "primary",
  size = "md",
  type = "button",
  disabled = false,
  loading = false,
  className = "",
  children,
  ...rest
}) {
  const classes = [
    "admin-btn",
    `admin-btn--${variant}`,
    `admin-btn--${size}`,
    loading ? "is-loading" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      {...rest}
    >
      {children}
    </button>
  );
}
