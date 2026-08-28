/**
 * AdminFormActions — static bottom save bar, centered buttons
 */
export default function AdminFormActions({
  className = "",
  children,
  ...rest
}) {
  const classes = ["admin-form-actions", className].filter(Boolean).join(" ");

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
