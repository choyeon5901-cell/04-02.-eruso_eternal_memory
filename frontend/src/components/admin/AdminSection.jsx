/**
 * AdminSection — flat section divider (no white round cards)
 */
import AdminIconLabel from "./AdminIconLabel";

export default function AdminSection({
  title,
  desc,
  meta,
  count,
  unit = "건",
  action,
  Icon,
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-section", className].filter(Boolean).join(" ");
  const heading = Icon && (typeof title === "string" || title == null)
    ? <AdminIconLabel Icon={Icon}>{title}</AdminIconLabel>
    : title;
  const titleEl = heading ? <h2 className="admin-section__title">{heading}</h2> : null;
  const resolvedMeta = meta
    ?? (count != null && count !== "" ? `총 ${Number(count) || 0}${unit}` : null);
  const hasAside = Boolean(resolvedMeta || action);

  return (
    <section className={classes} {...rest}>
      {hasAside ? (
        <div className="admin-section__head">
          {titleEl}
          <div className="admin-section__aside">
            {action}
            {resolvedMeta ? <p className="admin-section__meta">{resolvedMeta}</p> : null}
          </div>
        </div>
      ) : titleEl}
      {desc ? <p className="admin-section__desc">{desc}</p> : null}
      <div className="admin-section__body">{children}</div>
    </section>
  );
}
