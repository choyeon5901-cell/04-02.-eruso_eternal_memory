import { useMemo, useState } from "react";
import {
  auditKoreanDocument,
  normalizeKoreanDocumentText,
  KO_TYPO,
} from "../utils/koreanTypography";

const SEVERITY_COLOR = {
  error: "#C25450",
  warn: "#A8843A",
  info: "#6B7280",
};

const helpCircleBtn = {
  boxSizing: "border-box",
  width: 28,
  height: 28,
  minWidth: 28,
  maxWidth: 28,
  minHeight: 28,
  maxHeight: 28,
  aspectRatio: "1 / 1",
  borderRadius: "50%",
  border: "1.5px solid rgba(31,53,86,0.22)",
  background: "#fff",
  color: "#1F3556",
  fontWeight: 800,
  fontSize: 13,
  lineHeight: 1,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "0 0 28px",
  padding: 0,
  overflow: "hidden",
  WebkitAppearance: "none",
  appearance: "none",
};

const HELP_COPY =
  "금칙(줄 앞·끝 부호)·어절 단위 줄바꿈을 검수합니다. 「부고장 문서 표준」은 어절 기준으로 줄을 다시 나눕니다. 화면에는 표준 자간·줄간격이 적용됩니다.";

/**
 * 한글 문서/문구 검수 — 설명은 ?, 정리는 버튼
 */
export default function KoreanDocAudit({
  text,
  requireEndMark = false,
  maxLen = KO_TYPO.docMaxChars,
  showNormalizeHint = true,
  onApplyNormalized,
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const result = useMemo(
    () => auditKoreanDocument(text, { requireEndMark, maxLen }),
    [text, requireEndMark, maxLen]
  );

  if (!String(text || "").trim()) return null;
  if (!result.issues.length && !showNormalizeHint) return null;

  const canNormalize =
    showNormalizeHint &&
    result.normalizedLines.length > 0 &&
    typeof onApplyNormalized === "function" &&
    normalizeKoreanDocumentText(text, { maxLen }) !== String(text || "").trim();

  const warnCount = result.issues.filter((i) => i.severity === "warn" || i.severity === "error").length;

  return (
    <div
      className="ko-doc-audit"
      style={{
        marginTop: 12,
        letterSpacing: KO_TYPO.bodyLetterSpacing,
        wordBreak: "keep-all",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: helpOpen ? 8 : 10,
        }}
      >
        <div style={{ flex: 1, fontSize: 13, fontWeight: 800, color: "#1F3556" }}>
          한글 문서 검수
          {result.ok && warnCount === 0 ? (
            <span style={{ fontWeight: 600, color: "#8BA888", marginLeft: 8, fontSize: 12 }}>통과</span>
          ) : (
            <span style={{ fontWeight: 600, color: "#C25450", marginLeft: 8, fontSize: 12 }}>
              확인 {warnCount || result.issues.length}
            </span>
          )}
        </div>
        <button
          type="button"
          aria-label="검수 안내"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((v) => !v)}
          style={helpCircleBtn}
        >
          ?
        </button>
      </div>

      {helpOpen && (
        <div
          style={{
            margin: "0 0 12px",
            padding: "10px 0",
            borderTop: "1px solid rgba(31,53,86,0.1)",
            borderBottom: "1px solid rgba(31,53,86,0.1)",
            fontSize: 13,
            color: "#64748b",
            lineHeight: 1.65,
            textAlign: "left",
          }}
        >
          {HELP_COPY}
          <button
            type="button"
            onClick={() => setHelpOpen(false)}
            style={{
              display: "block",
              marginTop: 8,
              border: "none",
              background: "transparent",
              color: "#94a3b8",
              fontSize: 12,
              cursor: "pointer",
              padding: 0,
              textDecoration: "underline",
            }}
          >
            접기
          </button>
        </div>
      )}

      {result.issues.length > 0 && (
        <ul style={{ margin: "0 0 12px", paddingLeft: 18, fontSize: 12, lineHeight: 1.55 }}>
          {result.issues.map((issue, i) => (
            <li
              key={`${issue.code}-${i}`}
              style={{ color: SEVERITY_COLOR[issue.severity] || "#6B7280", marginBottom: 4 }}
            >
              {issue.message}
            </li>
          ))}
        </ul>
      )}

      {canNormalize ? (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <button
            type="button"
            className="ko-doc-audit-apply"
            onClick={() =>
              onApplyNormalized(normalizeKoreanDocumentText(text, { maxLen }))
            }
            style={{
              width: "100%",
              maxWidth: 320,
              height: 44,
              padding: 0,
              borderRadius: 0,
              border: "1.5px solid #e2e8f0",
              background: "#fff",
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 700,
              color: "#1F3556",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxSizing: "border-box",
            }}
          >
            부고장 문서 표준
          </button>
        </div>
      ) : null}
    </div>
  );
}
