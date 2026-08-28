import { AdminButton, AdminDetailModalShell } from "./admin";

const REASON_MAX = 2000;

export const INTERNMENT_MOVE_KINDS = [
  {
    id: "same",
    code: "동이전",
    label: "동 이전",
    desc: "이 봉안당 안의 다른 안치실로 옮깁니다.",
  },
  {
    id: "other",
    code: "타이전",
    label: "타 이전",
    desc: "다른 봉안당으로 옮기고 이 안치실을 비웁니다.",
  },
  {
    id: "dispose",
    code: "폐기",
    label: "폐기",
    desc: "안치를 폐기하고 이 안치실을 비웁니다. 추모관은 유지됩니다.",
  },
];

/**
 * 변경사유 입력·상세 보기 팝업
 */
export default function InternmentReasonModal({
  title,
  hint,
  value = "",
  readOnly = false,
  submitLabel = "다음",
  extraLabel,
  extraValue = "",
  extraPlaceholder,
  onExtraChange,
  extraRequired = false,
  onChange,
  onSubmit,
  onClose,
}) {
  const extraOk = !extraRequired || Boolean((extraValue || "").trim());
  const canSubmit = readOnly || (Boolean((value || "").trim()) && extraOk);
  return (
    <AdminDetailModalShell
      onClose={onClose}
      maxWidth={560}
      ariaLabelledBy="columb-reason-title"
      className="columb-reason-modal"
      footer={(
        <div className="columb-reason-modal__actions">
          <AdminButton type="button" variant="secondary" onClick={onClose}>
            {readOnly ? "닫기" : "취소"}
          </AdminButton>
          {readOnly ? null : (
            <AdminButton
              type="button"
              variant="gold"
              disabled={!canSubmit}
              onClick={() => canSubmit && onSubmit?.()}
            >
              {submitLabel}
            </AdminButton>
          )}
        </div>
      )}
    >
      <h3 id="columb-reason-title" className="admin-detail-modal__title">{title}</h3>
      {hint ? <p className="columb-reason-modal__hint">{hint}</p> : null}
      {readOnly ? (
        <div className="columb-reason-modal__body">{value || "—"}</div>
      ) : (
        <>
          {extraLabel ? (
            <label className="columb-reason-modal__field">
              {extraLabel}
              <input
                className="columb-reason-modal__text"
                value={extraValue}
                onChange={(e) => onExtraChange?.(e.target.value.slice(0, 120))}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder={extraPlaceholder || ""}
                autoFocus
              />
            </label>
          ) : null}
          <textarea
            className="columb-reason-modal__input"
            value={value}
            onChange={(e) => onChange?.(e.target.value.slice(0, REASON_MAX))}
            onKeyDown={(e) => e.stopPropagation()}
            rows={8}
            placeholder={`변경사유 (필수, ${REASON_MAX}자)`}
            autoFocus={!extraLabel}
          />
        </>
      )}
    </AdminDetailModalShell>
  );
}

export function InternmentKindModal({
  title,
  hint,
  value,
  onChange,
  onSubmit,
  onClose,
}) {
  const canSubmit = Boolean(value);
  return (
    <AdminDetailModalShell
      onClose={onClose}
      maxWidth={560}
      ariaLabelledBy="columb-kind-title"
      className="columb-reason-modal"
      footer={(
        <div className="columb-reason-modal__actions">
          <AdminButton type="button" variant="secondary" onClick={onClose}>
            취소
          </AdminButton>
          <AdminButton
            type="button"
            variant="gold"
            disabled={!canSubmit}
            onClick={() => canSubmit && onSubmit?.()}
          >
            다음
          </AdminButton>
        </div>
      )}
    >
      <h3 id="columb-kind-title" className="admin-detail-modal__title">{title}</h3>
      {hint ? <p className="columb-reason-modal__hint">{hint}</p> : null}
      <div className="columb-kind-list" role="radiogroup" aria-label="이전 구분">
        {INTERNMENT_MOVE_KINDS.map((k) => (
          <label
            key={k.id}
            className={`columb-kind-item${value === k.id ? " is-selected" : ""}`}
          >
            <input
              type="radio"
              name="internment-move-kind"
              value={k.id}
              checked={value === k.id}
              onChange={() => onChange(k.id)}
            />
            <span className="columb-kind-item__code">{k.code}</span>
            <span className="columb-kind-item__body">
              <strong>{k.label}</strong>
              <span>{k.desc}</span>
            </span>
          </label>
        ))}
      </div>
    </AdminDetailModalShell>
  );
}

export { REASON_MAX };
