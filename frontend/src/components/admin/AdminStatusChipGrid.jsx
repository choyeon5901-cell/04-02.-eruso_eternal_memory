/**
 * AdminStatusChipGrid — status filter chips; pads odd count with brand filler
 *
 * items: [{ key, label, count, active?, onClick? }]
 * Or pass children (interactive chips) — odd count still gets filler appended
 */
import { Children } from "react";

function BrandFiller() {
  return (
    <div className="admin-status-chip admin-status-filler" aria-hidden="true">
      <div className="admin-status-filler__brand">ERUSO</div>
      <div className="admin-status-filler__tagline">영원한 기억</div>
    </div>
  );
}

export default function AdminStatusChipGrid({
  items,
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-status-chips", className].filter(Boolean).join(" ");

  if (Array.isArray(items)) {
    const chips = items.map((item) => {
      const {
        key,
        label,
        count,
        active,
        onClick,
        className: itemClass,
        ...itemRest
      } = item;
      return (
        <div
          key={key}
          className={[
            "admin-status-chip",
            active ? "is-active" : "",
            itemClass,
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={onClick}
          role={onClick ? "button" : undefined}
          tabIndex={onClick ? 0 : undefined}
          onKeyDown={
            onClick
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onClick(e);
                  }
                }
              : undefined
          }
          {...itemRest}
        >
          <div className="admin-status-chip__label">{label}</div>
          {count != null ? (
            <div className="admin-status-chip__count">{count}</div>
          ) : null}
        </div>
      );
    });

    const needFiller = chips.length % 2 === 1;
    return (
      <div className={classes} {...rest}>
        {chips}
        {needFiller ? <BrandFiller /> : null}
      </div>
    );
  }

  const childArray = Children.toArray(children);
  const needFiller = childArray.length % 2 === 1;

  return (
    <div className={classes} {...rest}>
      {children}
      {needFiller ? <BrandFiller /> : null}
    </div>
  );
}
