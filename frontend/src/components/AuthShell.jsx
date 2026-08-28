/**
 * AuthShell — 로그인·회원가입 공통 split 레이아웃 (Design System v0.2)
 */
import { Flower, Sparkle, UsersThree } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import IrusoLogo from "./eruso/IrusoLogo";
import SiteLegalLinks from "./SiteLegalLinks";

const T = {
  navy900: "var(--eruso-navy-900)",
  navy700: "var(--eruso-navy-700)",
  gold600: "var(--eruso-gold-600)",
  cream50: "var(--eruso-cream-50)",
  ink500: "var(--eruso-ink-500)",
  font: "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif",
};

const BENEFITS = [
  { Icon: Flower, title: "온라인 추모관 개설", desc: "기본 추모관과 대표사진, 영상, 추모메세지까지" },
  { Icon: Sparkle, title: "온라인 제사 서비스", desc: "일반, 프리미엄, 3D 프리미엄 서비스" },
  { Icon: UsersThree, title: "가족 초대 5인", desc: "함께 추모하는 분과 함께하는 서비스" },
];

/**
 * @param {object} props
 * @param {"viewport"|"document"} [props.scrollMode]
 *   viewport: 100dvh 잠금(로그인 기본)
 *   document: 문서 스크롤(회원가입 요금제 — 모바일 겹침/늘어남 방지)
 */
export default function AuthShell({
  children,
  cardMaxWidth = 420,
  cardClassName = "",
  panelAlign = "center",
  scrollMode = "viewport",
}) {
  const isSignup = cardClassName.includes("signup-glass-card");
  const isDocumentScroll = scrollMode === "document" || cardClassName.includes("signup-glass-card--plans");

  const rightPanelClass = [
    "login-right-panel",
    panelAlign === "start" ? "is-top-aligned" : "",
    isSignup ? "login-right-panel--signup" : "",
    isDocumentScroll ? "login-right-panel--doc-scroll" : "",
  ].filter(Boolean).join(" ");

  const mainClass = [
    "login-main",
    isDocumentScroll ? "login-main--doc-scroll" : "login-main--viewport",
  ].join(" ");

  const cardStyle = cardMaxWidth != null ? { maxWidth: cardMaxWidth } : undefined;

  return (
    <main id="main-content" tabIndex={-1} className={mainClass}>
      <section
        className="login-brand-panel login-brand-panel--viewport"
        style={{
          position: "relative",
          background: [
            "linear-gradient(165deg, var(--eruso-navy-900) 0%, var(--eruso-navy-700) 100%)",
            "url(/assets/bg-memorial-park.jpg) center/cover no-repeat",
          ].join(", "),
          color: "#F5F1E8",
        }}
      >
        <div className="login-brand-panel__logo">
          <IrusoLogo height={38} light />
        </div>

        <div className="login-brand-panel__body">
          <div className="login-brand-panel__hero">
            <p className="login-brand-panel__eyebrow">welcome</p>
            <h2 className="login-brand-panel__title">
              가족의 자리를
              <br />
              함께 마련하시겠습니까
            </h2>
          </div>

          <div className="login-brand-panel__intro">
            <div className="login-brand-panel__rule" />
            <p className="login-brand-panel__desc">
              이루소는 사랑하는 이를 위한
              <br />
              디지털 추모의 자리입니다.
              <br />
              가족이 모은 사진과 마음이 영원의 공간에 머무릅니다.
            </p>
          </div>

          <div className="login-brand-panel__benefits">
            {BENEFITS.map(({ Icon, title, desc }) => (
              <div key={title} className="login-brand-benefit">
                <div className="login-brand-benefit__icon">
                  <Icon size={15} color="#E8D9B0" weight="regular" />
                </div>
                <div className="login-brand-benefit__text">
                  <div className="login-brand-benefit__title">{title}</div>
                  <div className="login-brand-benefit__desc">{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="login-brand-panel__footer">
          <div>© 2026 이루소 · eternal memory</div>
          <a
            href="https://eruso.co.kr"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-block",
              marginTop: 6,
              color: "inherit",
              opacity: 0.85,
              textDecoration: "none",
              fontSize: "inherit",
            }}
          >
            eruso.co.kr
          </a>
          <SiteLegalLinks variant="dark" />
        </div>
      </section>

      <section className={rightPanelClass}>
        <nav className="login-public-nav" aria-label="홈페이지 메뉴">
          <Link to="/community" className="login-public-nav__link">의견게시판</Link>
        </nav>
        <div className="login-right-panel__scroll">
          <div
            className={`login-glass-card ${cardClassName}`.trim()}
            style={cardStyle}
          >
            {children}
          </div>
        </div>
      </section>
    </main>
  );
}
