import { useLocation } from "react-router-dom";
import DisplayGuideLink from "./DisplayGuideLink";
import { DISPLAY_GUIDE_ADMIN_PATH, DISPLAY_GUIDE_PATH } from "../data/displayGuide";

const KIOSK_PREFIX = "/kiosk";

function isAdminContext(pathname) {
  return (
    pathname.startsWith("/admin")
    || pathname.startsWith("/consultations")
    || pathname === "/admin-login"
  );
}

function isDarkBar(pathname) {
  return (
    pathname === "/admin-login"
    || pathname.startsWith("/admin")
    || pathname.startsWith("/consultations")
    || pathname === "/home"
    || pathname.startsWith("/memorial/")
    || pathname === "/service-select"
    || pathname.startsWith("/jesa-trial")
  );
}

function isAuthPage(pathname) {
  return (
    pathname === "/login"
    || pathname === "/signup"
    || pathname === "/find-account"
  );
}

function hasFooterDisplayGuide(pathname) {
  return pathname === "/home" || pathname.startsWith("/memorial/");
}

function hideGlobalDisplayGuide(pathname) {
  return (
    pathname === "/points"
    || pathname === "/pricing"
    || pathname.startsWith("/payment/")
    || pathname === "/mypage"
    || pathname.startsWith("/family/")
    || (pathname.startsWith("/admin") && pathname !== "/admin-login")
    || pathname.startsWith("/consultations")
  );
}

export default function GlobalDisplayGuide() {
  const { pathname } = useLocation();

  if (pathname.startsWith(KIOSK_PREFIX)) return null;
  if (pathname === DISPLAY_GUIDE_PATH || pathname === DISPLAY_GUIDE_ADMIN_PATH) return null;
  if (hasFooterDisplayGuide(pathname)) return null;
  if (hideGlobalDisplayGuide(pathname)) return null;

  const audience = isAdminContext(pathname) ? "admin" : "user";
  const barClass = [
    "global-display-guide",
    isDarkBar(pathname) ? "global-display-guide--dark" : "",
    isAuthPage(pathname) ? "global-display-guide--auth" : "",
  ].filter(Boolean).join(" ");

  const linkVariant = isDarkBar(pathname)
    ? "dark"
    : isAuthPage(pathname)
      ? "auth"
      : "muted";

  return (
    <aside className={barClass} aria-label="화면 표시 안내">
      <DisplayGuideLink variant={linkVariant} audience={audience} mode="modal" />
    </aside>
  );
}
