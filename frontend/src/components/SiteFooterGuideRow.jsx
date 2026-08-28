import { useState } from "react";
import { BookOpen, ListChecks, Monitor, ShareNetwork } from "@phosphor-icons/react";
import DisplayGuideModal from "./DisplayGuideModal";

const ICON_PROPS = { size: 13, weight: "regular" };

/**
 * 사이트 하단 공통 안내 링크 행
 * 사이버 추모관 이용안내 | 이용절차 | 공유링크 복사 | 화면이 잘안보이면 클릭
 */
export default function SiteFooterGuideRow({ onShare, shareUrl }) {
  const [guideOpen, setGuideOpen] = useState(false);

  const handleShare = async () => {
    if (typeof onShare === "function") {
      await onShare();
      return;
    }
    const url = shareUrl || (typeof window !== "undefined" ? window.location.href : "");
    try {
      await navigator.clipboard.writeText(url);
      window.alert("링크가 복사되었습니다.");
    } catch {
      window.alert("링크 복사에 실패했습니다.");
    }
  };

  return (
    <>
      <div className="site-footer-guide-row">
        <a
          href="https://www.eruso.co.kr/#process"
          target="_blank"
          rel="noopener noreferrer"
        >
          <BookOpen {...ICON_PROPS} aria-hidden />
          사이버 추모관 이용안내
        </a>
        <a
          href="https://www.eruso.co.kr/#procedure"
          target="_blank"
          rel="noopener noreferrer"
        >
          <ListChecks {...ICON_PROPS} aria-hidden />
          이용절차
        </a>
        <button type="button" onClick={handleShare}>
          <ShareNetwork {...ICON_PROPS} aria-hidden />
          공유링크 복사
        </button>
        <button
          type="button"
          className="site-footer-guide-row__btn display-guide-link display-guide-link--footer"
          onClick={() => setGuideOpen(true)}
        >
          <Monitor {...ICON_PROPS} aria-hidden />
          화면이 잘안보이면 클릭
        </button>
      </div>
      <DisplayGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        audience="user"
      />
    </>
  );
}
