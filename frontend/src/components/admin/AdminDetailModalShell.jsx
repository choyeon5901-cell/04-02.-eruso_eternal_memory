import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";
import StableModalShell from "../StableModalShell";

/**
 * 관리자 상세 팝업 공통 쉘 (시안)
 * - 닫기(X): 상단 우측 고정 (스크롤되지 않음)
 * - 본문: 내부만 세로 스크롤
 * - footer: 하단 액션 고정 (선택)
 */
export default function AdminDetailModalShell({
  onClose,
  children,
  footer,
  maxWidth = 540,
  zIndex = 1000,
  ariaLabelledBy,
  className = "",
}) {
  const node = (
    <StableModalShell onClose={onClose} maxWidth={maxWidth} fixedHeight zIndex={zIndex}>
      <div className={`admin-detail-modal${className ? ` ${className}` : ""}`}>
        <button
          type="button"
          className="admin-detail-modal__close"
          onClick={onClose}
          aria-label="닫기"
        >
          <X size={18} weight="bold" aria-hidden />
        </button>
        <div
          className="admin-detail-modal__body"
          {...(ariaLabelledBy ? { "aria-labelledby": ariaLabelledBy } : {})}
        >
          {children}
        </div>
        {footer ? (
          <div className="admin-detail-modal__footer">{footer}</div>
        ) : null}
      </div>
    </StableModalShell>
  );
  if (typeof document === "undefined") return node;
  return createPortal(node, document.body);
}
