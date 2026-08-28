import { useEffect, useRef } from "react";
import useFocusTrap from "../hooks/useFocusTrap";
import HighContrastToggle from "./HighContrastToggle";
import TextSizeControl from "./TextSizeControl";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  ADMIN_DISPLAY_GUIDE_QA,
  DISPLAY_GUIDE_ADMIN_PATH,
  USER_DISPLAY_GUIDE,
} from "../data/displayGuide";

function UserGuideBody() {
  const guide = USER_DISPLAY_GUIDE;
  return (
    <>
      <p className="display-guide-modal__lead">{guide.lead}</p>
      <section className="display-guide-modal__section">
        <h3 className="display-guide-modal__section-title">먼저 이렇게 해보세요</h3>
        <div className="display-guide-page__tips">
          {guide.tips.map((tip) => (
            <article key={tip.title} className="display-guide-page__tip">
              <span className="display-guide-page__tip-icon" aria-hidden="true">{tip.icon}</span>
              <h4>{tip.title}</h4>
              <p>{tip.body}</p>
            </article>
          ))}
        </div>
      </section>
      {guide.steps.map((block) => (
        <section key={block.title} className="display-guide-modal__section">
          <h3 className="display-guide-modal__section-title">{block.title} 방법</h3>
          <ul className="display-guide-page__list display-guide-page__list--simple">
            {block.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <section className="display-guide-modal__section display-guide-modal__contact">
        <h3 className="display-guide-modal__section-title">{guide.contact.title}</h3>
        <p>{guide.contact.body}</p>
        <p className="display-guide-modal__email">
          이메일: <a href={`mailto:${guide.contact.email}`}>{guide.contact.email}</a>
        </p>
        <Link className="display-guide-page__btn display-guide-page__btn--primary" to={guide.contact.link}>
          {guide.contact.linkLabel}
        </Link>
      </section>
    </>
  );
}

function AdminGuideBody() {
  return (
    <>
      <p className="display-guide-modal__lead">
        로그인·회원가입 화면은 브라우저 100% 줌과 100dvh 기준으로 맞춰 두었습니다.
        운영 시 아래 항목을 우선 확인해 주세요.
      </p>
      <section className="display-guide-modal__section">
        <h3 className="display-guide-modal__section-title">QA 체크리스트 (요약)</h3>
        <ul className="display-guide-page__list display-guide-page__list--simple">
          {ADMIN_DISPLAY_GUIDE_QA.slice(0, 5).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <Link
        className="display-guide-page__btn display-guide-page__btn--primary"
        to={DISPLAY_GUIDE_ADMIN_PATH}
      >
        전체 운영 가이드 보기
      </Link>
    </>
  );
}

export default function DisplayGuideModal({ open, onClose, audience = "user" }) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef, { active: open, onEscape: onClose });

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const title = audience === "admin" ? "화면 최적화 안내 (운영)" : USER_DISPLAY_GUIDE.title;

  return createPortal(
    <div className="display-guide-modal" role="dialog" aria-modal="true" aria-labelledby="display-guide-modal-title">
      <button type="button" className="display-guide-modal__backdrop" aria-label="닫기" tabIndex={-1} onClick={onClose} />
      <div ref={dialogRef} className="display-guide-modal__panel" tabIndex={-1}>
        <header className="display-guide-modal__header">
          <div>
            <p className="display-guide-modal__eyebrow">이용 안내</p>
            <h2 id="display-guide-modal-title" className="display-guide-modal__title">{title}</h2>
            <div className="display-guide-settings" style={{ marginTop: 10 }}>
              <TextSizeControl variant="muted" placement="down" />
              <HighContrastToggle variant="muted" />
            </div>
          </div>
          <button type="button" className="display-guide-modal__close" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </header>
        <div className="display-guide-modal__body ko-doc ko-doc-prose">
          {audience === "admin" ? <AdminGuideBody /> : <UserGuideBody />}
        </div>
        <footer className="display-guide-modal__footer">
          <button type="button" className="display-guide-page__btn display-guide-page__btn--ghost" onClick={onClose}>
            닫기
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
