import { Link } from "react-router-dom";

export const LEGAL_PATHS = {
  terms: "/legal/service",
  privacyPolicy: "/legal/privacy-policy",
};

/**
 * 푸터 정책 링크.
 * 「개인정보 처리방침」은 이용약관·저작권과 굵기·색으로 구분한다.
 */
export default function SiteLegalLinks({ variant = "dark" }) {
  return (
    <nav className={`site-legal-links site-legal-links--${variant}`} aria-label="약관 및 정책">
      <Link to={LEGAL_PATHS.terms}>서비스 이용약관</Link>
      <Link to={LEGAL_PATHS.privacyPolicy} className="site-legal-links__privacy">
        개인정보 처리방침
      </Link>
    </nav>
  );
}
