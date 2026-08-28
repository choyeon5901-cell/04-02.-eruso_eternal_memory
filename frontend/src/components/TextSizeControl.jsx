import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TextT } from "@phosphor-icons/react";
import {
  TEXT_SCALE_OPTIONS,
  initTextScale,
  optionById,
  readTextScaleId,
  setTextScale,
} from "../textScale";

const MENU_WIDTH = 188;

/**
 * 디지털 정부 UI/UX — 화면 크기 조정 (5단계)
 */
export default function TextSizeControl({ className = "", variant = "muted", placement = "up" }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState(readTextScaleId);
  const [menuStyle, setMenuStyle] = useState(null);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const current = optionById(id);

  useEffect(() => {
    initTextScale();
    setId(readTextScaleId());
    const onChange = (e) => setId(e.detail);
    window.addEventListener("eruso:text-scale", onChange);
    return () => window.removeEventListener("eruso:text-scale", onChange);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return undefined;
    }
    const place = () => {
      const btn = rootRef.current?.querySelector(".text-size-control__btn");
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const left = Math.min(
        Math.max(8, r.right - MENU_WIDTH),
        window.innerWidth - MENU_WIDTH - 8,
      );
      setMenuStyle(
        placement === "up"
          ? { left, bottom: window.innerHeight - r.top + 6 }
          : { left, top: r.bottom + 6 },
      );
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, placement]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (rootRef.current?.contains(e.target) || listRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const menu = open && menuStyle
    ? createPortal(
      <ul
        ref={listRef}
        className="text-size-control__list text-size-control__list--portal"
        role="listbox"
        aria-label="화면 크기"
        style={menuStyle}
      >
        {TEXT_SCALE_OPTIONS.map((opt) => (
          <li key={opt.id} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={opt.id === id}
              className={`text-size-control__opt${opt.id === id ? " is-active" : ""}`}
              onClick={() => {
                setTextScale(opt.id);
                setId(opt.id);
                setOpen(false);
              }}
            >
              {opt.label}
              <span className="text-size-control__pct">{Math.round(opt.scale * 100)}%</span>
            </button>
          </li>
        ))}
      </ul>,
      document.body,
    )
    : null;

  return (
    <div
      ref={rootRef}
      className={`text-size-control text-size-control--${variant} text-size-control--${placement} ${className}`.trim()}
    >
      <button
        type="button"
        className="text-size-control__btn"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`화면 크기 조정, 현재 ${current.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        <TextT size={14} weight="bold" aria-hidden />
        <span>화면 크기</span>
        <span className="text-size-control__value">{current.label}</span>
      </button>
      {menu}
    </div>
  );
}
