import { useState } from "react";

const CREAM = "var(--eruso-cream-50,#FAF8F5)";

const wrapStyle = {
  width: "100%",
  padding: 0,
  background: CREAM,
  minHeight: "calc(100vh - 108px)",
  boxSizing: "border-box",
};

const headerBandStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "28px 32px 20px",
  background: CREAM,
};

const bodyBandStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "28px 32px 72px",
  background: "#ffffff",
  borderTop: "1px solid rgba(31,53,86,0.08)",
};

const eyebrowStyle = {
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: "0.18em",
  textTransform: "uppercase",
  color: "var(--eruso-gold-600,#C7A65B)",
  marginBottom: 8,
  marginTop: 0,
};

const titleStyle = {
  margin: 0,
  flex: 1,
  fontSize: 26,
  fontWeight: 800,
  color: "var(--eruso-navy-900,#1F3556)",
  lineHeight: 1.3,
  textAlign: "left",
  letterSpacing: "-0.02em",
  wordBreak: "keep-all",
};

const helpCircleBtn = {
  boxSizing: "border-box",
  width: 32,
  height: 32,
  minWidth: 32,
  maxWidth: 32,
  minHeight: 32,
  maxHeight: 32,
  aspectRatio: "1 / 1",
  borderRadius: 2,
  border: "1.5px solid rgba(31,53,86,0.22)",
  background: "#fff",
  color: "#1F3556",
  fontWeight: 800,
  fontSize: 15,
  lineHeight: 1,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "0 0 32px",
  padding: 0,
  overflow: "hidden",
  WebkitAppearance: "none",
  appearance: "none",
};

/**
 * 추모관 상세 탭 공통 쉘 — 부고장과 동일
 * 상단 cream(제목·?) / 하단 흰색(본문) / 그룹 간격
 */
export default function DetailTabShell({
  eyebrow = "",
  title,
  help,
  helpLabel = "이용 안내",
  maxWidth = 960,
  children,
  loading = false,
  loadingText = "불러오는 중…",
}) {
  const [helpOpen, setHelpOpen] = useState(false);

  if (loading) {
    return (
      <section className="detail-tab-shell" style={wrapStyle}>
        <div style={headerBandStyle}>
          <div style={{ maxWidth, margin: "0 auto", color: "#64748b" }}>{loadingText}</div>
        </div>
      </section>
    );
  }

  return (
    <section className="detail-tab-shell" style={wrapStyle}>
      <div className="detail-tab-shell__header" style={headerBandStyle}>
        <div style={{ maxWidth, margin: "0 auto" }}>
          {eyebrow ? <p style={eyebrowStyle}>{eyebrow}</p> : null}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginBottom: helpOpen ? 12 : 8,
            }}
          >
            <h2 style={titleStyle}>{title}</h2>
            {help ? (
              <button
                type="button"
                aria-label={helpLabel}
                aria-expanded={helpOpen}
                onClick={() => setHelpOpen((v) => !v)}
                style={helpCircleBtn}
              >
                ?
              </button>
            ) : null}
          </div>
          {help && helpOpen ? (
            <div
              className="detail-tab-shell__help"
              style={{
                margin: "0 0 8px",
                padding: "12px 0",
                borderTop: "1px solid rgba(44,62,80,0.1)",
                borderBottom: "1px solid rgba(44,62,80,0.1)",
                fontSize: 13,
                color: "#64748b",
                lineHeight: 1.7,
                wordBreak: "keep-all",
                textAlign: "left",
              }}
            >
              {typeof help === "string" ? <p style={{ margin: 0 }}>{help}</p> : help}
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
          ) : null}
        </div>
      </div>

      <div className="detail-tab-shell__body" style={bodyBandStyle}>
        <div
          className="detail-tab-shell__inner"
          style={{
            maxWidth,
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: 56,
          }}
        >
          {children}
        </div>
      </div>
    </section>
  );
}

/** 소메뉴 그룹 섹션 */
export function DetailTabSection({ title, children, right }) {
  return (
    <div className="detail-tab-section" style={{ padding: "0 4px" }}>
      {(title || right) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 10,
            paddingBottom: 8,
            borderBottom: "2px solid rgba(31,53,86,0.18)",
          }}
        >
          {title ? (
            <div
              style={{
                flex: 1,
                fontSize: 16,
                fontWeight: 800,
                color: "#1F3556",
                textAlign: "left",
                letterSpacing: "-0.02em",
                lineHeight: 1.25,
                wordBreak: "keep-all",
              }}
            >
              {title}
            </div>
          ) : (
            <div style={{ flex: 1 }} />
          )}
          {right || null}
        </div>
      )}
      {children}
    </div>
  );
}

export const detailTabFieldGridStyle = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "8px 14px",
  alignItems: "start",
};

export const detailTabInputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 8px",
  borderRadius: 0,
  border: "none",
  borderBottom: "1px solid #e2e8f0",
  fontSize: 14,
  color: "#1F3556",
  background: "#ffffff",
  outline: "none",
  lineHeight: 1.35,
};

export const detailTabFullBtnStyle = {
  width: "100%",
  maxWidth: 320,
  height: 44,
  padding: 0,
  borderRadius: 0,
  border: "none",
  cursor: "pointer",
  background: "var(--eruso-navy-900,#1F3556)",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxSizing: "border-box",
};
