import { useEffect, useLayoutEffect, useRef, useState } from "react";
import useFocusTrap from "../hooks/useFocusTrap";

/**
 * 모바일 주소창·소프트키로 하단이 흔들리지 않는 공통 모달 쉘.
 * - 열릴 때 visualViewport 높이를 px로 고정
 * - 배경 스크롤/바운스 차단
 * - fixedHeight: 패널 높이도 고정 → 내부만 스크롤
 */
export default function StableModalShell({
  onClose,
  children,
  maxWidth = 520,
  fixedHeight = false,
  zIndex = 2000,
  overlayPad = 12,
}) {
  const [frame, setFrame] = useState(() => readViewportFrame());
  const lockedH = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useFocusTrap(dialogRef, { active: true, onEscape: () => onCloseRef.current?.() });

  useLayoutEffect(() => {
    const f = readViewportFrame();
    lockedH.current = f.height;
    setFrame(f);
  }, []);

  useEffect(() => {
    const prev = {
      overflow: document.body.style.overflow,
      paddingRight: document.body.style.paddingRight,
      position: document.body.style.position,
      top: document.body.style.top,
      width: document.body.style.width,
      left: document.body.style.left,
      right: document.body.style.right,
    };
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const sb = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    if (sb > 0) document.body.style.paddingRight = `${sb}px`;

    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current?.();
    };

    // 주소창 변화로 레이아웃이 흔들리지 않도록 — 높이 재계산 금지(고정 유지)
    // offset만 visualViewport에 맞춰 상단 클리핑 방지
    const onVv = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      setFrame((prevFrame) => ({
        ...prevFrame,
        offsetTop: vv.offsetTop || 0,
        offsetLeft: vv.offsetLeft || 0,
        width: vv.width || window.innerWidth,
        // height는 최초 잠금값 유지
        height: lockedH.current || prevFrame.height,
      }));
    };

    window.addEventListener("keydown", onKey);
    window.visualViewport?.addEventListener("resize", onVv);
    window.visualViewport?.addEventListener("scroll", onVv);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.visualViewport?.removeEventListener("resize", onVv);
      window.visualViewport?.removeEventListener("scroll", onVv);
      document.body.style.overflow = prev.overflow;
      document.body.style.paddingRight = prev.paddingRight;
      document.body.style.position = prev.position;
      document.body.style.top = prev.top;
      document.body.style.width = prev.width;
      document.body.style.left = prev.left;
      document.body.style.right = prev.right;
      window.scrollTo(0, scrollY);
    };
  }, []);

  const pad = fixedHeight ? overlayPad : Math.max(overlayPad, 16);
  const panelMaxH = Math.max(240, frame.height - pad * 2);
  const panelH = fixedHeight ? Math.min(panelMaxH, Math.round(panelMaxH * 0.96)) : undefined;

  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        top: frame.offsetTop,
        left: frame.offsetLeft,
        width: frame.width,
        height: frame.height,
        background: "rgba(0,0,0,0.52)",
        zIndex,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: pad,
        overflow: "hidden",
        overflowX: "hidden",
        boxSizing: "border-box",
        overscrollBehavior: "none",
        touchAction: "none",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: 2,
          width: "100%",
          maxWidth,
          minWidth: 0,
          margin: 0,
          boxSizing: "border-box",
          overflowX: "hidden",
          boxShadow: "0 20px 60px rgba(0,0,0,0.28)",
          overscrollBehavior: "contain",
          touchAction: "manipulation",
          ...(fixedHeight
            ? {
                height: panelH,
                maxHeight: panelH,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                flexShrink: 0,
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
              }
            : {
                maxHeight: panelMaxH,
                overflowY: "auto",
                WebkitOverflowScrolling: "touch",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
              }),
        }}
      >
        {children}
      </div>
    </div>
  );
}

function readViewportFrame() {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  return {
    width: vv?.width || (typeof window !== "undefined" ? window.innerWidth : 360),
    height: vv?.height || (typeof window !== "undefined" ? window.innerHeight : 640),
    offsetTop: vv?.offsetTop || 0,
    offsetLeft: vv?.offsetLeft || 0,
  };
}
