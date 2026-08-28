/**
 * AdminSplitPane — list + detail/overview (flat)
 * list / panel slots, or children
 */
export default function AdminSplitPane({
  list,
  panel,
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-split-pane", "admin-room-split", className]
    .filter(Boolean)
    .join(" ");

  if (list != null || panel != null) {
    return (
      <div className={classes} {...rest}>
        <div className="admin-room-list-card">{list}</div>
        <div className="admin-split-pane__panel">{panel}</div>
      </div>
    );
  }

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
