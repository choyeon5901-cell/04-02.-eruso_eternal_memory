import { Link, useLocation } from "react-router-dom";

const ADMIN_ITEMS = [
  { path: "/admin/dashboard", group: "메인 요약", name: "대시보드" },
  { path: "/admin/home", group: "추모 및 콘텐츠 관리", name: "추모관 관리" },
  { path: "/admin/funeral-notices", group: "추모 및 콘텐츠 관리", name: "부고장 관리" },
  { path: "/admin/deceased-media", group: "추모 및 콘텐츠 관리", name: "고인 미디어" },
  { path: "/admin/jesa-sessions", group: "추모 및 콘텐츠 관리", name: "제사방 현황" },
  { path: "/consultations", group: "고객 및 서비스 운영", name: "상담·이용신청" },
  { path: "/admin/user-assignments", group: "고객 및 서비스 운영", name: "사용자 배분" },
  { path: "/admin/anniversary-notify", group: "고객 및 서비스 운영", name: "기일 알림" },
  { path: "/admin/community", group: "커뮤니티 관리", name: "커뮤니티 의견" },
  { path: "/admin/community/user", group: "커뮤니티 관리", name: "커뮤니티 의견" },
  { path: "/admin/community/homepage", group: "커뮤니티 관리", name: "커뮤니티 의견" },
  { path: "/admin/stats", group: "통계 및 시스템 설정", name: "통계 및 로그" },
  { path: "/admin/page-visits", group: "통계 및 시스템 설정", name: "접속 URL 통계" },
  { path: "/admin", group: "통계 및 시스템 설정", name: "시스템 관리" },
];

const USER_ITEMS = [
  { path: "/home", name: "홈" },
  { path: "/mypage", name: "마이페이지" },
  { path: "/pricing", name: "요금제" },
  { path: "/points", name: "포인트" },
  { path: "/consultation", name: "이용 문의" },
  { path: "/community", name: "홈페이지 의견게시판" },
  { path: "/my/community", name: "게시판" },
  { path: "/guide/display/admin", name: "운영 안내" },
  { path: "/guide/display", name: "이용 안내" },
  { path: "/legal/privacy-policy", name: "개인정보 처리방침" },
  { path: "/legal/privacy", name: "개인정보 수집 및 이용 동의" },
  { path: "/legal/service", name: "서비스 이용약관" },
  { path: "/legal/marketing", name: "마케팅 정보 수신 동의" },
];

const HIDE = [
  "/login",
  "/signup",
  "/admin-login",
  "/kiosk",
  "/payment",
  "/find-account",
];

function matchAdmin(pathname) {
  return ADMIN_ITEMS.find((item) =>
    item.path === "/admin"
      ? pathname === "/admin" || pathname === "/admin/"
      : pathname === item.path || pathname.startsWith(`${item.path}/`)
  );
}

function matchUser(pathname) {
  if (pathname.startsWith("/memorial/")) {
    return { name: "추모관" };
  }
  return USER_ITEMS.find((item) =>
    pathname === item.path || pathname.startsWith(`${item.path}/`)
  );
}

export function buildBreadcrumbs(pathname) {
  if (HIDE.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return [];

  const admin = matchAdmin(pathname);
  if (admin) {
    return [
      { label: "관리", to: "/admin/dashboard" },
      { label: admin.group },
      { label: admin.name },
    ];
  }

  const user = matchUser(pathname);
  if (!user) return [];
  if (user.name === "홈" || pathname === "/home") {
    return [{ label: "홈" }];
  }
  return [
    { label: "홈", to: "/home" },
    { label: user.name },
  ];
}

/**
 * 디지털 정부 UI/UX 브레드크럼.
 * 제목 왼쪽 위, 한 줄. 현재 화면은 링크가 아니다.
 */
export default function AppBreadcrumb({ items, variant = "user", className = "" }) {
  const { pathname } = useLocation();
  const crumbs = items?.length ? items : buildBreadcrumbs(pathname);
  if (!crumbs.length) return null;

  return (
    <nav
      className={`app-breadcrumb app-breadcrumb--${variant} ${className}`.trim()}
      aria-label="브레드크럼"
    >
      <ol className="app-breadcrumb__list">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${i}`} className="app-breadcrumb__item">
              {i > 0 ? <span className="app-breadcrumb__sep" aria-hidden="true">/</span> : null}
              {last || !crumb.to ? (
                <span className="app-breadcrumb__here" aria-current={last ? "page" : undefined}>
                  {crumb.label}
                </span>
              ) : (
                <Link className="app-breadcrumb__link" to={crumb.to}>{crumb.label}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
