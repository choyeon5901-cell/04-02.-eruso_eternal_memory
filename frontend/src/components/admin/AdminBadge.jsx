/**
 * AdminBadge — short status label
 * tone: neutral | info | success | warning | danger | brand
 */
const TONES = ["neutral", "info", "success", "warning", "danger", "brand"];

export default function AdminBadge({
  tone = "neutral",
  className = "",
  children,
  ...rest
}) {
  const safeTone = TONES.includes(tone) ? tone : "neutral";
  const classes = ["admin-badge", `admin-badge--${safeTone}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  );
}
