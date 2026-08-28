/**
 * ConfirmModal — 브라우저 window.confirm 대체
 * (네이티브 다이얼로그는 상단에 사이트 URL을 노출함)
 */
import React, { useCallback, useRef, useState } from "react";
import useFocusTrap from "../hooks/useFocusTrap";

const T = {
  navy900: "var(--eruso-navy-900, #0B1E3D)",
  navy700: "var(--eruso-navy-700, #304D73)",
  gold600: "var(--eruso-gold-600, #C7A65B)",
  cream50: "var(--eruso-cream-50, #FAF8F5)",
  ink900: "var(--eruso-ink-900, #1F2937)",
  ink700: "var(--eruso-ink-700, #374151)",
  ink500: "var(--eruso-ink-500, #6B7280)",
  danger: "var(--eruso-danger, #DC2626)",
  font: "var(--eruso-font-sans, 'Pretendard','Noto Sans KR',sans-serif)",
};

/**
 * @returns {[confirmFn, modalNode]}
 * confirmFn(opts) → Promise<boolean>
 *
 * opts: string | {
 *   title?, message, confirmLabel?, cancelLabel?,
 *   variant?: 'default'|'points'|'danger'|'info',
 *   cost?, balance?, hideCancel?
 * }
 */
export function useAppConfirm() {
  const [cfg, setCfg] = useState(null);
  const resolveRef = useRef(null);

  const confirm = useCallback((options) => {
    const opts =
      typeof options === "string"
        ? { message: options }
        : options && typeof options === "object"
          ? options
          : { message: "" };
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setCfg(opts);
    });
  }, []);

  const finish = useCallback((ok) => {
    const r = resolveRef.current;
    resolveRef.current = null;
    setCfg(null);
    r?.(ok);
  }, []);

  const modal = cfg ? (
    <ConfirmModal
      title={cfg.title}
      message={cfg.message}
      confirmLabel={cfg.confirmLabel}
      cancelLabel={cfg.cancelLabel}
      variant={cfg.variant || "default"}
      cost={cfg.cost}
      balance={cfg.balance}
      hideCancel={cfg.hideCancel}
      onConfirm={() => finish(true)}
      onCancel={() => finish(false)}
    />
  ) : null;

  return [confirm, modal];
}

export default function ConfirmModal({
  title,
  message,
  confirmLabel = "확인",
  cancelLabel = "취소",
  variant = "default",
  cost,
  balance,
  hideCancel = false,
  onConfirm,
  onCancel,
}) {
  const isPoints = variant === "points";
  const isDanger = variant === "danger";
  const heading =
    title
    || (isPoints ? "포인트로 등록" : isDanger ? "확인" : "안내");
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef, { active: true, onEscape: onCancel });

  return (
    <div
      ref={dialogRef}
      style={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="eruso-confirm-title"
      tabIndex={-1}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div style={styles.card}>
        <div style={styles.accent} />
        <div
          style={{
            ...styles.iconWrap,
            background: isDanger
              ? "rgba(220,38,38,0.10)"
              : "rgba(199,166,91,0.14)",
            borderColor: isDanger
              ? "rgba(220,38,38,0.28)"
              : "rgba(199,166,91,0.35)",
            color: isDanger ? T.danger : T.gold600,
          }}
          aria-hidden="true"
        >
          {isPoints ? "P" : isDanger ? "!" : "i"}
        </div>
        <h2 id="eruso-confirm-title" style={styles.title}>
          {heading}
        </h2>
        {message ? (
          <p style={styles.body}>
            {String(message)
              .split("\n")
              .map((line, i, arr) => (
                <React.Fragment key={i}>
                  {line}
                  {i < arr.length - 1 ? <br /> : null}
                </React.Fragment>
              ))}
          </p>
        ) : null}

        {isPoints && (cost != null || balance != null) && (
          <div style={styles.metaBox}>
            {cost != null && (
              <div style={styles.metaRow}>
                <span style={styles.metaLabel}>차감 예정</span>
                <span style={styles.metaCost}>
                  {Number(cost).toLocaleString("ko-KR")}P
                </span>
              </div>
            )}
            {balance != null && (
              <div style={styles.metaRow}>
                <span style={styles.metaLabel}>현재 잔액</span>
                <span style={styles.metaBalance}>
                  {Number(balance).toLocaleString("ko-KR")}P
                </span>
              </div>
            )}
          </div>
        )}

        <div style={styles.btnRow}>
          {!hideCancel && (
            <button type="button" style={styles.btnSecondary} onClick={onCancel}>
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            style={{
              ...styles.btnPrimary,
              ...(isDanger
                ? { background: T.danger, color: "#fff" }
                : { background: T.gold600, color: T.navy900 }),
              ...(hideCancel ? { flex: 1 } : null),
            }}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    zIndex: 12000,
    background: "rgba(11,30,61,0.55)",
    backdropFilter: "blur(4px)",
    WebkitBackdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "1rem",
    overflow: "hidden",
    boxSizing: "border-box",
    fontFamily: T.font,
  },
  card: {
    position: "relative",
    background: T.cream50,
    borderRadius: 2,
    padding: "1.75rem 1.5rem 1.35rem",
    maxWidth: 400,
    width: "100%",
    boxShadow: "0 24px 64px rgba(11,30,61,0.22)",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "0.65rem",
  },
  accent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    background: T.gold600,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 2,
    border: "1px solid",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
    fontWeight: 800,
    letterSpacing: "-0.02em",
  },
  title: {
    margin: 0,
    fontSize: "1.125rem",
    fontWeight: 700,
    color: T.navy900,
    letterSpacing: "-0.01em",
  },
  body: {
    margin: 0,
    fontSize: "0.9375rem",
    color: T.ink700,
    lineHeight: 1.65,
    wordBreak: "keep-all",
  },
  metaBox: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    background: "rgba(199,166,91,0.10)",
    border: "1px solid rgba(199,166,91,0.28)",
    borderRadius: 2,
    padding: "0.75rem 1rem",
  },
  metaRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  metaLabel: { fontSize: "0.8125rem", color: T.ink500 },
  metaCost: { fontSize: "1.15rem", fontWeight: 700, color: T.gold600 },
  metaBalance: { fontSize: "0.9375rem", fontWeight: 600, color: T.ink900 },
  btnRow: {
    display: "flex",
    gap: "0.65rem",
    marginTop: "0.4rem",
  },
  btnSecondary: {
    flex: 1,
    height: 44,
    borderRadius: 2,
    border: "1px solid rgba(31,41,55,0.18)",
    background: "transparent",
    cursor: "pointer",
    fontSize: "0.9375rem",
    color: T.ink700,
    fontWeight: 600,
    fontFamily: T.font,
  },
  btnPrimary: {
    flex: 1.4,
    height: 44,
    borderRadius: 2,
    border: "none",
    cursor: "pointer",
    fontSize: "0.9375rem",
    fontWeight: 700,
    fontFamily: T.font,
  },
};
