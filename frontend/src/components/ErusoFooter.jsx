/**
 * ErusoFooter — eruso 디자인 시스템 v0.2 푸터
 *
 * 핸드오프 EruShared.jsx의 ErusoFooter 기반.
 * 좌측: 로고 + 브랜드 문구 + "eternal memory" overline
 * 우측: 서비스 / 고객 안내 2열 링크
 * 하단: 저작권
 *
 * props:
 *   logoMode   'personal' | 'corporate'
 *   links      object — { 서비스: [{label, href}], 고객안내: [{label, href}] }
 *              (기본값 내장)
 *   copyright  string  — 저작권 문구 (기본: 내장 문구)
 *   style      object
 *
 * 사용 예)
 *   import ErusoFooter from "../components/ErusoFooter";
 *
 *   <ErusoFooter />
 *   <ErusoFooter logoMode="corporate" />
 */
import IrusoLogo from "./eruso/IrusoLogo";
import { LEGAL_PATHS } from "./SiteLegalLinks";

const DEFAULT_LINKS = {
  서비스: [
    { label: "추모관 열기",        href: "#" },
    { label: "AI 추모 콘텐츠",     href: "#" },
    { label: "라이브 인수 서비스",  href: "#" },
    { label: "요금 플랜",          href: "#" },
  ],
  고객안내: [
    { label: "화면이 잘 안 보이나요?", href: "/guide/display" },
    { label: "서비스 이용약관",    href: LEGAL_PATHS.terms },
    { label: "개인정보 처리방침",  href: LEGAL_PATHS.privacyPolicy, emphasize: true },
    { label: "이용 문의",          href: "/consultation" },
  ],
};

const S = {
  footer: {
    marginTop: 80,
    padding: "48px 32px 32px",
    borderTop: "1px solid rgba(31,53,86,0.06)",
    background: "var(--eruso-paper)",
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 13,
    lineHeight: 1.65,
    color: "var(--eruso-ink-500)",
  },
  inner: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    maxWidth: 1200,
    margin: "0 auto",
    flexWrap: "wrap",
    gap: 32,
  },
  brand: { maxWidth: 320 },
  tagline: {
    marginTop: 14,
    color: "var(--eruso-ink-500)",
    letterSpacing: "-0.011em",
    lineHeight: 1.7,
  },
  overline: {
    marginTop: 16,
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: "0.20em",
    textTransform: "uppercase",
    color: "var(--eruso-gold-700)",
  },
  linkGroups: { display: "flex", gap: 56 },
  groupTitle: {
    fontFamily: "var(--eruso-font-sans)",
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    color: "var(--eruso-ink-900)",
    marginBottom: 14,
  },
  linkList: { display: "flex", flexDirection: "column", gap: 10 },
  link: {
    color: "var(--eruso-ink-500)",
    textDecoration: "none",
    fontSize: 13,
    letterSpacing: "-0.011em",
    fontFamily: "var(--eruso-font-sans)",
  },
  privacy: {
    color: "var(--eruso-navy-900)",
    fontWeight: 700,
    fontSize: 14,
  },
  bottom: {
    maxWidth: 1200,
    margin: "32px auto 0",
    paddingTop: 18,
    borderTop: "1px solid rgba(31,53,86,0.06)",
    fontSize: 12,
    color: "var(--eruso-ink-400)",
    letterSpacing: "-0.008em",
  },
};

export default function ErusoFooter({
  logoMode  = "personal",
  links     = DEFAULT_LINKS,
  copyright = "© 2025 이루소 · 소중한 기억을 함께 간직합니다.",
  style     = {},
}) {
  return (
    <footer style={{ ...S.footer, ...style }}>
      <div style={S.inner}>
        {/* 좌측 브랜드 */}
        <div style={S.brand}>
          <IrusoLogo mode={logoMode} height={52} />
          <p style={S.tagline}>
            가족과 함께 모이는 디지털 추모의 자리.<br />
            소중한 기억을 영원히 간직합니다.
          </p>
          <div style={S.overline}>eternal memory</div>
        </div>

        {/* 우측 링크 */}
        <div style={S.linkGroups}>
          {Object.entries(links).map(([title, items]) => (
            <div key={title}>
              <div style={S.groupTitle}>{title}</div>
              <div style={S.linkList}>
                {items.map(item => (
                  <a
                    key={item.label}
                    href={item.href}
                    className={item.emphasize ? "site-legal-links__privacy" : undefined}
                    style={item.emphasize ? { ...S.link, ...S.privacy } : S.link}
                    onMouseEnter={e => { e.currentTarget.style.color = "var(--eruso-navy-700)"; }}
                    onMouseLeave={e => {
                      e.currentTarget.style.color = item.emphasize
                        ? "var(--eruso-navy-900)"
                        : "var(--eruso-ink-500)";
                    }}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={S.bottom}>{copyright}</div>
    </footer>
  );
}
