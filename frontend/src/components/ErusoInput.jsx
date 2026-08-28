/**
 * ErusoInput / ErusoTextarea — eruso 디자인 시스템 v0.2 입력 컴포넌트
 *
 * ErusoInput  — 단일 행 텍스트 입력
 * ErusoTextarea — 여러 행 텍스트 입력
 *
 * 공통 props:
 *   label       string    — 레이블 (없으면 미표시)
 *   hint        string    — 보조 텍스트 (레이블 우측)
 *   error       string    — 오류 메시지 (입력창 아래, 레드)
 *   icon        ReactNode — 좌측 아이콘 (Phosphor 컴포넌트)
 *   iconEnd     ReactNode — 우측 아이콘 (패스워드 토글 등)
 *   disabled    boolean
 *   style       object    — wrapper 스타일 override
 *   inputStyle  object    — input/textarea 스타일 override
 *   ...rest               — input/textarea 기본 props 전달
 *
 * ErusoTextarea 추가 props:
 *   rows        number    — 기본 5
 *   resize      boolean   — 세로 리사이즈 허용 (기본 false)
 *
 * 사용 예)
 *   import { ErusoInput, ErusoTextarea } from "../components/ErusoInput";
 *
 *   <ErusoInput label="이름" placeholder="홍길동" />
 *   <ErusoInput label="이메일" type="email" error="유효하지 않은 이메일입니다." />
 *   <ErusoInput label="검색" icon={<MagnifyingGlass size={16} />} />
 *   <ErusoTextarea label="추모 메시지" rows={5} />
 */
import { forwardRef, useState } from "react";

/* ── 공통 토큰 ── */
const T = {
  font:         "var(--eruso-font-sans)",
  radius:       "var(--eruso-r-sm)",
  borderNormal: "1px solid var(--eruso-ink-200)",
  borderFocus:  "1px solid var(--eruso-navy-400)",
  borderError:  "1px solid var(--eruso-danger)",
  bgNormal:     "#fff",
  bgDisabled:   "var(--eruso-ink-100)",
  shadow:       "0 0 0 3px rgba(48,77,115,0.12)",
  shadowError:  "0 0 0 3px rgba(194,84,80,0.14)",
};

/* ── 레이블 행 ── */
function LabelRow({ label, hint, htmlFor }) {
  if (!label && !hint) return null;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
      {label && (
        <label htmlFor={htmlFor} style={{
          fontFamily: T.font, fontSize: 13, fontWeight: 500,
          color: "var(--eruso-ink-700)", letterSpacing: "-0.008em",
        }}>
          {label}
        </label>
      )}
      {hint && (
        <span style={{
          fontFamily: T.font, fontSize: 12,
          color: "var(--eruso-ink-400)", letterSpacing: "-0.008em",
        }}>
          {hint}
        </span>
      )}
    </div>
  );
}

/* ── 오류 메시지 ── */
function ErrorMsg({ error }) {
  if (!error) return null;
  return (
    <div style={{
      marginTop: 6, fontFamily: T.font, fontSize: 12,
      color: "var(--eruso-danger)", letterSpacing: "-0.008em",
    }}>
      {error}
    </div>
  );
}

/* ── 입력창 공통 스타일 계산 ── */
function inputStyle({ focused, error, disabled, hasIcon, hasIconEnd, override }) {
  return {
    width: "100%",
    boxSizing: "border-box",
    fontFamily: T.font,
    fontSize: 14,
    fontWeight: 400,
    letterSpacing: "-0.011em",
    color: "var(--eruso-ink-900)",
    background: disabled ? T.bgDisabled : T.bgNormal,
    border: error ? T.borderError : focused ? T.borderFocus : T.borderNormal,
    borderRadius: T.radius,
    outline: "none",
    boxShadow: error && focused
      ? T.shadowError
      : focused ? T.shadow : "none",
    transition: "border-color var(--eruso-duration-sm) var(--eruso-ease), box-shadow var(--eruso-duration-sm) var(--eruso-ease)",
    cursor: disabled ? "not-allowed" : "text",
    opacity: disabled ? 0.56 : 1,
    padding: [
      "11px",
      hasIconEnd ? "38px" : "14px",
      "11px",
      hasIcon    ? "38px" : "14px",
    ].join(" "),
    ...override,
  };
}

/* ── ErusoInput ── */
export const ErusoInput = forwardRef(function ErusoInput(
  {
    label,
    hint,
    error,
    icon,
    iconEnd,
    disabled = false,
    style: wrapStyle = {},
    inputStyle: inputOverride = {},
    id,
    ...rest
  },
  ref
) {
  const [focused, setFocused] = useState(false);
  const uid = id || (label ? `eruso-input-${label}` : undefined);

  return (
    <div style={{ display: "flex", flexDirection: "column", ...wrapStyle }}>
      <LabelRow label={label} hint={hint} htmlFor={uid} />

      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        {/* 좌측 아이콘 */}
        {icon && (
          <span style={{
            position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)",
            color: error ? "var(--eruso-danger)" : "var(--eruso-ink-400)",
            display: "flex", alignItems: "center", pointerEvents: "none",
          }}>
            {icon}
          </span>
        )}

        <input
          ref={ref}
          id={uid}
          disabled={disabled}
          style={inputStyle({ focused, error, disabled, hasIcon: !!icon, hasIconEnd: !!iconEnd, override: inputOverride })}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...rest}
        />

        {/* 우측 아이콘 */}
        {iconEnd && (
          <span style={{
            position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
            color: "var(--eruso-ink-400)",
            display: "flex", alignItems: "center",
          }}>
            {iconEnd}
          </span>
        )}
      </div>

      <ErrorMsg error={error} />
    </div>
  );
});

/* ── ErusoTextarea ── */
export const ErusoTextarea = forwardRef(function ErusoTextarea(
  {
    label,
    hint,
    error,
    disabled  = false,
    rows      = 5,
    resize    = false,
    style: wrapStyle = {},
    inputStyle: inputOverride = {},
    id,
    ...rest
  },
  ref
) {
  const [focused, setFocused] = useState(false);
  const uid = id || (label ? `eruso-textarea-${label}` : undefined);

  return (
    <div style={{ display: "flex", flexDirection: "column", ...wrapStyle }}>
      <LabelRow label={label} hint={hint} htmlFor={uid} />

      <textarea
        ref={ref}
        id={uid}
        rows={rows}
        disabled={disabled}
        style={{
          ...inputStyle({ focused, error, disabled, hasIcon: false, hasIconEnd: false, override: {} }),
          resize: resize ? "vertical" : "none",
          lineHeight: 1.65,
          ...inputOverride,
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...rest}
      />

      <ErrorMsg error={error} />
    </div>
  );
});

/* default export는 ErusoInput */
export default ErusoInput;
