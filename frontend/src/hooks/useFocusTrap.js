import { useEffect, useRef } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const NON_TEXT_INPUT = new Set(["button", "submit", "reset", "hidden", "file", "image"]);

function listFocusable(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter((el) => {
    if (el.getAttribute("aria-hidden") === "true") return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    return el.getClientRects().length > 0;
  });
}

function isTextEntry(el) {
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  return !NON_TEXT_INPUT.has(String(el.type || "text").toLowerCase());
}

function pickInitialFocus(root) {
  const items = listFocusable(root);
  const text = items.find(isTextEntry);
  if (text) return text;
  const notClose = items.find((el) => el.getAttribute("aria-label") !== "닫기");
  return notClose || items[0] || root;
}

/** 모달이 열려 있는 동안 Tab을 컨테이너 안에 가둔다. Escape는 onEscape. */
export default function useFocusTrap(containerRef, { active = true, onEscape } = {}) {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active) return undefined;
    const root = containerRef?.current;
    if (!root) return undefined;

    const prev = document.activeElement;
    const first = pickInitialFocus(root);
    if (typeof first.focus === "function") {
      first.focus();
    }

    const onKey = (e) => {
      if (e.key === "Escape") {
        onEscapeRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const items = listFocusable(root);
      if (!items.length) {
        e.preventDefault();
        root.focus?.();
        return;
      }
      const i = items.indexOf(document.activeElement);
      if (e.shiftKey) {
        if (i <= 0) {
          e.preventDefault();
          items[items.length - 1].focus();
        }
      } else if (i === items.length - 1) {
        e.preventDefault();
        items[0].focus();
      }
    };

    root.addEventListener("keydown", onKey);
    return () => {
      root.removeEventListener("keydown", onKey);
      if (prev && typeof prev.focus === "function") {
        try { prev.focus(); } catch { /* unmounted */ }
      }
    };
  }, [active, containerRef]);
}
