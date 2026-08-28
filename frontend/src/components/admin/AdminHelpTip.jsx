import { useState } from "react";

export default function AdminHelpTip({ label = "안내", align = "end", children }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={["admin-help-tip", align === "start" ? "admin-help-tip--start" : ""].filter(Boolean).join(" ")}>
      <button
        type="button"
        className={`admin-help-tip__btn${open ? " is-open" : ""}`}
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((v) => !v)}
      >
        ?
      </button>
      {open ? (
        <div className="admin-help-tip__panel" role="region" aria-label={label}>
          {children}
        </div>
      ) : null}
    </span>
  );
}
