import { Link, useNavigate } from "react-router-dom";
import {
  ADMIN_DISPLAY_GUIDE_BROWSERS,
  ADMIN_DISPLAY_GUIDE_LIMITS,
  ADMIN_DISPLAY_GUIDE_PRIORITY,
  ADMIN_DISPLAY_GUIDE_QA,
  ADMIN_DISPLAY_GUIDE_SECTIONS,
} from "../data/displayGuide";
import HighContrastToggle from "../components/HighContrastToggle";
import TextSizeControl from "../components/TextSizeControl";
import "../App.css";

/** 운영·관리자용 — 기술 가이드 */
export default function AdminDisplayGuidePage() {
  const navigate = useNavigate();

  return (
    <main className="display-guide-page display-guide-page--admin ko-doc ko-doc-prose">
      <div className="display-guide-page__inner">
        <header className="display-guide-page__hero">
          <p className="display-guide-page__eyebrow">Operations Guide</p>
          <h1 className="display-guide-page__title">화면 최적화 안내 (운영)</h1>
          <p className="display-guide-page__lead">
            로그인·회원가입 화면의 브레이크포인트, 브라우저별 확인, QA 체크리스트입니다.
            일반 사용자에게는 <Link to="/guide/display">쉬운 이용 안내</Link> 페이지를 안내해 주세요.
          </p>
          <div className="display-guide-page__actions">
            <TextSizeControl variant="muted" placement="down" />
            <HighContrastToggle variant="muted" />
            <button type="button" className="display-guide-page__btn display-guide-page__btn--ghost" onClick={() => navigate(-1)}>
              이전 화면
            </button>
            <Link className="display-guide-page__btn display-guide-page__btn--primary" to="/admin-login">
              관리자 로그인
            </Link>
          </div>
        </header>

        {ADMIN_DISPLAY_GUIDE_SECTIONS.map((section) => (
          <section key={section.id} className="display-guide-page__section">
            <h2 className="display-guide-page__section-title">{section.title}</h2>
            <div className="display-guide-page__table-wrap">
              <table className="display-guide-page__table">
                <caption className="visually-hidden">{section.title}</caption>
                <tbody>
                  {section.rows.map(([label, value]) => (
                    <tr key={`${section.id}-${label}`}>
                      <th scope="row">{label}</th>
                      <td>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}

        <section className="display-guide-page__section">
          <h2 className="display-guide-page__section-title">브라우저·기기별 확인</h2>
          <div className="display-guide-page__cards">
            {ADMIN_DISPLAY_GUIDE_BROWSERS.map((item) => (
              <article key={item.name} className="display-guide-page__card">
                <h3>{item.name}</h3>
                <p><strong>플랫폼</strong> {item.platforms}</p>
                <p><strong>권장 해상도</strong> {item.sizes}</p>
                <p>{item.notes}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="display-guide-page__section">
          <h2 className="display-guide-page__section-title">QA 체크리스트</h2>
          <ul className="display-guide-page__list">
            {ADMIN_DISPLAY_GUIDE_QA.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="display-guide-page__section">
          <h2 className="display-guide-page__section-title">권장 테스트 우선순위</h2>
          <div className="display-guide-page__table-wrap">
            <table className="display-guide-page__table">
              <caption className="visually-hidden">권장 테스트 우선순위</caption>
              <thead>
                <tr>
                  <th scope="col">우선순위</th>
                  <th scope="col">브라우저</th>
                  <th scope="col">해상도</th>
                </tr>
              </thead>
              <tbody>
                {ADMIN_DISPLAY_GUIDE_PRIORITY.map((row) => (
                  <tr key={`${row.priority}-${row.browser}-${row.size}`}>
                    <th scope="row">{row.priority}</th>
                    <td>{row.browser}</td>
                    <td>{row.size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="display-guide-page__section">
          <h2 className="display-guide-page__section-title">알려진 제한</h2>
          <ul className="display-guide-page__list display-guide-page__list--muted">
            {ADMIN_DISPLAY_GUIDE_LIMITS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <footer className="display-guide-page__footer">
          <p>© 2026 이루소 · eternal memory</p>
          <p>문의  :  dn5901@erum2026.co.kr</p>
        </footer>
      </div>
    </main>
  );
}
