/**
 * AdminErrorBanner — API / auth error banner (danger tone)
 */
export default function AdminErrorBanner({
  message,
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-error-banner", className].filter(Boolean).join(" ");
  const content =
    message ??
    children ??
    "요청을 처리하지 못했습니다. 새로고침 후 재로그인해 주세요.";

  return (
    <div className={classes} role="alert" {...rest}>
      <div className="admin-error-banner__message">{content}</div>
    </div>
  );
}
