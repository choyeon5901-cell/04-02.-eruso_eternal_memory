import { useState } from "react";
import DisplayGuideModal from "./DisplayGuideModal";

const LABELS = {
  user: "화면이 잘 안 보이나요?",
  admin: "화면 최적화 안내 (운영)",
};

/**
 * 화면 안내 — 클릭 시 팝업
 * @param {"user"|"admin"} audience
 * @param {"dark"|"muted"|"auth"|"footer"} variant
 */
export default function DisplayGuideTrigger({
  audience = "user",
  variant = "muted",
  className = "",
  style,
}) {
  const [open, setOpen] = useState(false);
  const classNames = [
    "display-guide-link",
    `display-guide-link--${variant}`,
    variant === "footer" ? "site-footer-guide-row__btn" : "",
    className,
  ].filter(Boolean).join(" ");

  return (
    <>
      <button
        type="button"
        className={classNames}
        style={style}
        onClick={() => setOpen(true)}
      >
        {LABELS[audience]}
      </button>
      <DisplayGuideModal
        open={open}
        onClose={() => setOpen(false)}
        audience={audience}
      />
    </>
  );
}
