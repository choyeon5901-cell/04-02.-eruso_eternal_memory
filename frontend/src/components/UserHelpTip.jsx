/**
 * 공통 도움말 (?): 클릭 시 중앙 팝업. 물음표는 버튼 정중앙 고정.
 */
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** 버튼 안에서 항상 정중앙 — 폰트 글리프 치우침 무시 */
export function HelpIconGlyph() {
  return (
    <span className="help-icon-glyph" aria-hidden="true">
      ?
    </span>
  );
}

export default function UserHelpTip({ title = "안내", size = "md", children }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const panel =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            className="user-help-tip-overlay"
            onClick={() => setOpen(false)}
            role="presentation"
          >
            <div
              className="user-help-tip-panel"
              role="dialog"
              aria-modal="true"
              aria-label={title}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="user-help-tip-panel__head">
                <strong>{title}</strong>
                <button type="button" className="user-help-tip-panel__close" onClick={() => setOpen(false)}>
                  닫기
                </button>
              </div>
              <div className="user-help-tip-panel__body">{children}</div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <span className="help-disclosure help-disclosure--inline">
        <button
          type="button"
          className={`help-icon-button${size === "sm" ? " help-icon-button--sm" : ""}`}
          aria-label={title}
          aria-expanded={open}
          aria-haspopup="dialog"
          title={title}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((v) => !v);
          }}
        >
          <HelpIconGlyph />
        </button>
      </span>
      {panel}
    </>
  );
}
