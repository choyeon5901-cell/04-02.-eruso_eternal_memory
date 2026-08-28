import { useState } from "react";
import { Link } from "react-router-dom";
import { CaretRight, X } from "@phosphor-icons/react";
import { getLegalDocument, LEGAL_VERSION, REQUIRED_TERM_KEYS, TERMS_ITEMS } from "../data/legalDocuments";

function TermsModal({ docId, onClose }) {
  const doc = getLegalDocument(docId);
  if (!doc) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        background: "rgba(0,0,0,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: 2,
          width: "100%",
          maxWidth: 560,
          maxHeight: "min(80vh, 720px)",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 24px 64px rgba(0,0,0,0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "18px 20px",
            borderBottom: "1px solid rgba(31,53,86,0.08)",
          }}
        >
          <div>
            <h2 id="terms-modal-title" style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "var(--eruso-navy-900, #1F3556)" }}>
              {doc.title}
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 11, color: "var(--eruso-ink-400, #94a3b8)" }}>
              시행일 {LEGAL_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "1px solid var(--eruso-ink-200, #e2e8f0)",
              background: "#fff",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} />
          </button>
        </div>
        <div style={{ overflow: "auto", padding: "20px 22px", flex: 1 }}>
          {doc.sections.map((section) => (
            <section key={section.heading} style={{ marginBottom: 20 }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700, color: "var(--eruso-navy-700, #304D73)" }}>
                {section.heading}
              </h3>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.75, color: "var(--eruso-ink-600, #475569)", whiteSpace: "pre-line" }}>
                {section.body}
              </p>
            </section>
          ))}
        </div>
        <div style={{ padding: "14px 20px", borderTop: "1px solid rgba(31,53,86,0.08)" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: "100%",
              padding: "12px",
              borderRadius: 2,
              border: "none",
              background: "var(--eruso-navy-700, #304D73)",
              color: "#fff",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

function Checkbox({ checked, onChange, large }) {
  const size = large ? 22 : 18;
  return (
    <span
      role="checkbox"
      aria-checked={checked}
      tabIndex={0}
      onClick={() => onChange?.(!checked)}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          onChange?.(!checked);
        }
      }}
      style={{
        width: size,
        height: size,
        borderRadius: 2,
        flexShrink: 0,
        border: checked ? "none" : "1.5px solid var(--eruso-ink-200, #e2e8f0)",
        background: checked ? "var(--eruso-gold-600, #C7A65B)" : "#fff",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
      }}
    >
      {checked && (
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 12 12" fill="none">
          <path d="M2 6l3 3 5-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

/**
 * @param {{ agreed: Record<string, boolean>, onChange: (next: Record<string, boolean>) => void, variant?: 'card'|'plain'|'compact'|'dense' }} props
 */
export default function TermsAgreement({ agreed, onChange, variant = "card" }) {
  const [modalDoc, setModalDoc] = useState(null);

  const toggleAll = (v) => {
    const next = { all: v };
    TERMS_ITEMS.forEach((item) => { next[item.key] = v; });
    onChange(next);
  };

  const toggleOne = (key, v) => {
    const next = { ...agreed, [key]: v };
    next.all = TERMS_ITEMS.every((item) => !!next[item.key]);
    onChange(next);
  };

  const wrapStyle =
    variant === "card"
      ? { background: "#fff", borderRadius: 2, padding: "6px 18px", boxShadow: "0 4px 12px rgba(31,53,86,0.06)" }
      : variant === "compact" || variant === "dense"
        ? { padding: 0 }
        : { padding: "4px 0" };

  const isDense = variant === "dense";
  const rowPad = isDense ? "3px 0" : variant === "compact" ? "8px 0" : "11px 0";
  const allRowPad = isDense ? "5px 0" : variant === "compact" ? "10px 0" : "14px 0";
  const fontMain = isDense ? 11 : variant === "compact" ? 13 : 14;
  const fontAll = isDense ? 12 : variant === "compact" ? 14 : 15;
  const itemGap = isDense ? 6 : variant === "compact" ? 8 : 12;

  return (
    <>
      <div className={isDense ? "terms-agreement--dense" : undefined} style={wrapStyle}>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: variant === "compact" || isDense ? 10 : 12,
            padding: allRowPad,
            borderBottom: "1px solid rgba(31,53,86,0.06)",
            cursor: "pointer",
          }}
        >
          <Checkbox checked={!!agreed.all} onChange={toggleAll} large={variant !== "compact" && !isDense} />
          <span style={{ fontSize: fontAll, fontWeight: 600, color: "var(--eruso-ink-900, #1e293b)" }}>
            전체 약관에 동의합니다
          </span>
        </label>

        {TERMS_ITEMS.map((item, idx) => (
          <div
            key={item.key}
            className={isDense ? "terms-agreement__row" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: itemGap,
              padding: rowPad,
              borderBottom: idx < TERMS_ITEMS.length - 1 ? "1px solid rgba(31,53,86,0.04)" : "none",
            }}
          >
            <Checkbox checked={!!agreed[item.key]} onChange={(v) => toggleOne(item.key, v)} />
            <span style={{
              fontSize: fontMain,
              color: item.key === "privacyPolicy" ? "var(--eruso-navy-900, #1F3556)" : "var(--eruso-ink-600, #475569)",
              fontWeight: item.key === "privacyPolicy" ? 700 : 400,
              flex: 1,
              lineHeight: 1.35,
            }}>
              <span style={{ color: item.required ? "var(--eruso-danger, #c25450)" : "var(--eruso-ink-400, #94a3b8)", marginRight: 3, fontSize: isDense ? 10 : variant === "compact" ? 11 : 12, fontWeight: 600 }}>
                {item.required ? "(필수)" : "(선택)"}
              </span>
              {item.label}
            </span>
            <button
              type="button"
              onClick={() => setModalDoc(item.docId)}
              style={{
                background: "none",
                border: "none",
                padding: 4,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                color: "var(--eruso-ink-400, #94a3b8)",
              }}
              aria-label={`${item.label} 전문 보기`}
            >
              <CaretRight size={14} weight="light" />
            </button>
          </div>
        ))}
      </div>

      {variant !== "compact" && variant !== "dense" && (
      <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--eruso-ink-400, #94a3b8)", lineHeight: 1.5 }}>
        약관 전문은{" "}
        <Link to="/legal/service" target="_blank" rel="noopener noreferrer" style={{ color: "var(--eruso-navy-700, #304D73)", fontWeight: 600 }}>
          서비스 이용약관
        </Link>
        {" · "}
        <Link to="/legal/privacy-policy" target="_blank" rel="noopener noreferrer" className="site-legal-links__privacy" style={{ color: "var(--eruso-navy-900, #1F3556)", fontWeight: 700 }}>
          개인정보 처리방침
        </Link>
        에서도 확인할 수 있습니다.
      </p>
      )}

      {modalDoc && <TermsModal docId={modalDoc} onClose={() => setModalDoc(null)} />}
    </>
  );
}

export function validateRequiredTerms(agreed) {
  if (REQUIRED_TERM_KEYS.some((key) => !agreed?.[key])) {
    return "필수 약관(서비스 이용약관, 개인정보 처리방침, 개인정보 수집·이용)에 동의해 주세요.";
  }
  return "";
}

export function termsPayloadFromAgreed(agreed) {
  return {
    agree_service_terms: !!agreed?.service,
    agree_privacy_policy: !!agreed?.privacyPolicy,
    agree_privacy: !!agreed?.privacy,
    agree_marketing: !!agreed?.marketing,
    terms_version: LEGAL_VERSION,
  };
}
