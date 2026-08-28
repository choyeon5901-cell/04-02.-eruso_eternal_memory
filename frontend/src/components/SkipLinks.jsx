import { useLocation } from "react-router-dom";

const MAIN_SEL = "#main-content, main, [role='main']";
const NAV_SEL = "#primary-nav, [role='navigation'], .admin-desktop-sidebar, .user-home-header";

function focusTarget(el) {
  if (!el) return;
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "start", behavior: "smooth" });
}

function resolve(selector) {
  return document.querySelector(selector);
}

/**
 * 디지털 정부 UI/UX: 건너뛰기 링크.
 * 문서 최상단, 최대 3개. 초점을 받을 때만 보인다.
 */
export default function SkipLinks() {
  useLocation();

  const goMain = (e) => {
    e.preventDefault();
    focusTarget(resolve(MAIN_SEL));
  };

  const goNav = (e) => {
    e.preventDefault();
    focusTarget(resolve(NAV_SEL) || resolve(MAIN_SEL));
  };

  return (
    <nav className="skip-links" aria-label="건너뛰기 링크">
      <a className="skip-link" href="#main-content" onClick={goMain}>
        본문 바로가기
      </a>
      <a className="skip-link" href="#primary-nav" onClick={goNav}>
        주 메뉴 바로가기
      </a>
    </nav>
  );
}
