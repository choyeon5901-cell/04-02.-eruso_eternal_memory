import { Link, useNavigate } from "react-router-dom";
import AppBreadcrumb from "../components/AppBreadcrumb";
import HighContrastToggle from "../components/HighContrastToggle";
import TextSizeControl from "../components/TextSizeControl";
import { USER_DISPLAY_GUIDE } from "../data/displayGuide";
import "../App.css";

/** 사용자용 — 쉬운 표현의 화면 안내 */
export default function DisplayGuidePage() {
  const navigate = useNavigate();
  const guide = USER_DISPLAY_GUIDE;

  return (
    <main className="display-guide-page display-guide-page--user ko-doc ko-doc-prose">
      <div className="display-guide-page__inner">
        <header className="display-guide-page__hero">
          <AppBreadcrumb variant="user" />
          <p className="display-guide-page__eyebrow">이용 안내</p>
          <h1 className="display-guide-page__title">{guide.title}</h1>
          <p className="display-guide-page__lead">{guide.lead}</p>
          <div className="display-guide-page__actions">
            <TextSizeControl variant="muted" placement="down" />
            <HighContrastToggle variant="muted" />
            <button type="button" className="display-guide-page__btn display-guide-page__btn--ghost" onClick={() => navigate(-1)}>
              이전 화면
            </button>
            <Link className="display-guide-page__btn display-guide-page__btn--primary" to="/login">
              로그인
            </Link>
            <Link className="display-guide-page__btn display-guide-page__btn--ghost" to="/signup">
              회원가입
            </Link>
          </div>
        </header>

        <section className="display-guide-page__section">
          <h2 className="display-guide-page__section-title">먼저 이렇게 해보세요</h2>
          <div className="display-guide-page__tips">
            {guide.tips.map((tip) => (
              <article key={tip.title} className="display-guide-page__tip">
                <span className="display-guide-page__tip-icon" aria-hidden="true">{tip.icon}</span>
                <h3>{tip.title}</h3>
                <p>{tip.body}</p>
              </article>
            ))}
          </div>
        </section>

        {guide.steps.map((block) => (
          <section key={block.title} className="display-guide-page__section">
            <h2 className="display-guide-page__section-title">{block.title} 방법</h2>
            <ul className="display-guide-page__list display-guide-page__list--simple">
              {block.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}

        <section className="display-guide-page__section display-guide-page__contact">
          <h2 className="display-guide-page__section-title">{guide.contact.title}</h2>
          <p className="display-guide-page__contact-text">{guide.contact.body}</p>
          <p className="display-guide-page__contact-email">
            이메일: <a href={`mailto:${guide.contact.email}`}>{guide.contact.email}</a>
          </p>
          <Link className="display-guide-page__btn display-guide-page__btn--primary" to={guide.contact.link}>
            {guide.contact.linkLabel}
          </Link>
        </section>

        <footer className="display-guide-page__footer">
          <p>© 2026 이루소 · eternal memory</p>
        </footer>
      </div>
    </main>
  );
}
