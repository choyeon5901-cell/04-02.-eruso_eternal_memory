import { useState } from "react";

/** 부고장과 동일한 원형 ? 버튼 */
export const helpCircleBtnStyle = {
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
  fontSize: 14,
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

export const requiredAsteriskStyle = {
  color: "#dc2626",
  fontWeight: 800,
  marginLeft: 2,
};

/** 필수값 빨간 * */
export function RequiredMark() {
  return <span style={requiredAsteriskStyle} aria-hidden>*</span>;
}

/**
 * 긴 설명을 ? 로 접기
 * @param {string|React.ReactNode} children 도움말 본문
 */
export function HelpHint({ children, label = "이용 안내", style, tone = "light" }) {
  const [open, setOpen] = useState(false);
  if (!children) return null;
  const dark = tone === "dark";
  return (
    <span style={{ display: "inline-flex", position: "relative", alignItems: "center", flexShrink: 0, ...style }}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{
          ...helpCircleBtnStyle,
          ...(dark
            ? { background: "rgba(255,255,255,0.12)", borderColor: "rgba(247,241,230,0.35)", color: "#F7F1E6" }
            : null),
        }}
      >
        ?
      </button>
      {open ? (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 50,
            width: "min(78vw, 280px)",
            padding: "10px 12px",
            borderRadius: 0,
            background: dark ? "rgba(31,53,86,0.96)" : "#fff",
            border: dark ? "1px solid rgba(247,241,230,0.25)" : "1px solid #e2e8f0",
            boxShadow: "0 8px 24px rgba(15,23,42,0.16)",
            fontSize: 13,
            color: dark ? "rgba(247,241,230,0.9)" : "#64748b",
            lineHeight: 1.7,
            wordBreak: "keep-all",
            textAlign: "left",
          }}
        >
          {typeof children === "string" ? <p style={{ margin: 0 }}>{children}</p> : children}
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              display: "block",
              marginTop: 6,
              border: "none",
              background: "transparent",
              color: dark ? "rgba(247,241,230,0.55)" : "#94a3b8",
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
    </span>
  );
}

/** 제목 행: 타이틀 + ? */
export function TitleWithHelp({ title, help, as: Tag = "h2", titleStyle, rowStyle, helpTone = "light" }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", ...rowStyle }}>
      <Tag style={{ margin: 0, flex: "1 1 auto", minWidth: 0, ...titleStyle }}>{title}</Tag>
      {help ? <HelpHint tone={helpTone}>{help}</HelpHint> : null}
    </div>
  );
}

/** 필드 라벨: 텍스트 + 필수* + 선택 ? */
export function FieldLabel({ children, required, help, style, compact }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: compact ? 4 : 6,
        marginBottom: compact ? 2 : 4,
        flexWrap: "nowrap",
        minHeight: compact ? 18 : undefined,
        ...style,
      }}
    >
      <span style={{ fontSize: compact ? 11 : 12, fontWeight: 600, color: "#64748b", letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>
        {children}
        {required ? <RequiredMark /> : null}
      </span>
      {help ? (
        <HelpHint style={compact ? { transform: "scale(0.85)", transformOrigin: "left center" } : undefined}>
          {help}
        </HelpHint>
      ) : null}
    </div>
  );
}

/** 애매한 소형 버튼 대신 — 가로 길게 · 가운데 */
export const fullWidthBtnStyle = {
  width: "100%",
  maxWidth: 360,
  margin: "0 auto",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  height: 44,
  padding: "0 16px",
  borderRadius: 0,
  border: "none",
  cursor: "pointer",
  background: "#1F3556",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
  fontFamily: "inherit",
  boxSizing: "border-box",
};

export const fullWidthOutlineBtnStyle = {
  ...fullWidthBtnStyle,
  background: "#fff",
  color: "#1F3556",
  border: "1.5px solid #e2e8f0",
};

/** 파일 업로드 — 유형·크기·개수 안내 (디지털 정부 UI/UX) */
export function FileUploadHint({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} className="file-upload-hint">
      {children}
    </p>
  );
}

/** 버튼 그룹을 세로·가운데 정렬 */
export function CenterButtonStack({ children, style }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        width: "100%",
        marginTop: 14,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
