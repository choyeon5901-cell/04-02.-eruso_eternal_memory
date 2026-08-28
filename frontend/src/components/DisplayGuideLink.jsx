import { useState } from "react";
import { Link } from "react-router-dom";
import DisplayGuideModal from "./DisplayGuideModal";
import { DISPLAY_GUIDE_ADMIN_PATH, DISPLAY_GUIDE_PATH } from "../data/displayGuide";

const LABELS = {
  user: "화면이 잘 안 보이나요?",
  admin: "화면 최적화 안내 (운영)",
};

/**
 * 화면 안내 링크
 * @param {"user"|"admin"} audience - user: 쉬운 안내, admin: 운영 가이드
 * @param {"route"|"modal"} mode - route: 페이지 이동, modal: 팝업
 */
export default function DisplayGuideLink({
  variant = "muted",
  audience = "user",
  className = "",
  mode = "route",
}) {
  const [open, setOpen] = useState(false);
  const classNames = ["display-guide-link", `display-guide-link--${variant}`, className]
    .filter(Boolean)
    .join(" ");

  if (mode === "modal") {
    return (
      <>
        <button type="button" className={classNames} onClick={() => setOpen(true)}>
          {LABELS[audience]}
        </button>
        <DisplayGuideModal open={open} onClose={() => setOpen(false)} audience={audience} />
      </>
    );
  }

  const path = audience === "admin" ? DISPLAY_GUIDE_ADMIN_PATH : DISPLAY_GUIDE_PATH;
  return (
    <Link to={path} className={classNames}>
      {LABELS[audience]}
    </Link>
  );
}
