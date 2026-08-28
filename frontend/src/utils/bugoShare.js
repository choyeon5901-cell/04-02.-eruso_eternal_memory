/**
 * 부고장 공유 문구 / 표시용 헬퍼
 * 줄바꿈·금칙·검수는 koreanTypography 모듈 사용
 */

import { breakKoreanMemorialLines } from "./koreanTypography";

export {
  breakKoreanMemorialLines,
  breakKoreanLines,
  auditKoreanDocument,
  normalizeKoreanDocumentText,
  applyKinsoku,
  ensureOfficialEndMark,
  KO_TYPO,
  koBodyStyle,
  koTitleStyle,
} from "./koreanTypography";

export function formatDeceasedHonorific(name) {
  const raw = String(name || "").trim();
  if (!raw) return "故 고인";
  const cleaned = raw.replace(/^故\s*/, "").replace(/^고\s*/, "").trim();
  if (/님$/.test(cleaned)) return `故 ${cleaned}`;
  return `故 ${cleaned}님`;
}

/** 제목용: ■ 故 OO 님 부고 ■ */
export function formatDeceasedTitleHonorific(name) {
  const raw = String(name || "").trim();
  if (!raw) return "故 고인 님";
  const cleaned = raw
    .replace(/^故\s*/, "")
    .replace(/^고\s*/, "")
    .replace(/님$/u, "")
    .trim();
  return `故 ${cleaned || "고인"} 님`;
}

export const DEFAULT_BUGO_CLOSING =
  "일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다.";

/** @deprecated breakKoreanMemorialLines 사용 — 호환용 */
export function formatBugoClosingLines(message) {
  return breakKoreanMemorialLines(message || DEFAULT_BUGO_CLOSING, { maxLen: 14 });
}

export function formatParlorLine(notice) {
  if (!notice) return "";
  return [notice.funeral_hall_name, notice.parlor_info].filter(Boolean).join(" ").trim();
}

/** 발인 표시 — 참고 앱 스타일: 03월 07일 */
export function formatFuneralDateLine(notice) {
  if (!notice?.funeral_datetime) return "";
  const text = String(notice.funeral_datetime).trim();
  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const timePart = text.replace(iso[0], "").trim();
    const base = `${iso[2]}월 ${iso[3]}일`;
    return timePart ? `${base} ${timePart}` : base;
  }
  const kor = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (kor) {
    const mm = String(kor[1]).padStart(2, "0");
    const dd = String(kor[2]).padStart(2, "0");
    return text.replace(kor[0], `${mm}월 ${dd}일`);
  }
  return text;
}

export function formatMournerAccountLine(mourner) {
  if (!mourner) return "";
  const who = [mourner.relation, mourner.name].filter(Boolean).join(" ").trim();
  const bank = [
    mourner.bank_name,
    mourner.account_number,
    mourner.account_holder ? `(예금주 ${mourner.account_holder})` : "",
  ]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (!bank) return who ? `상주: ${who}` : "";
  return who ? `${who} 계좌: ${bank}` : `계좌: ${bank}`;
}

/** 카카오 피드 카드 제목: [장례식장] 故OO님의 모바일 부고장 */
export function buildKakaoFeedTitle(notice) {
  const honorific = formatDeceasedHonorific(notice?.deceased_name).replace(/\s+/g, "");
  const hall = String(notice?.funeral_hall_name || "").trim() || "추모관";
  return `[${hall}] ${honorific}의 모바일 부고장`;
}

/**
 * 카톡 붙여넣기용 부고 문구 (참고 앱 양식)
 * 故 OO님께서 별세하심에…
 * ■ 故 OO님 부고 ■
 * URL
 * 혜량 문구
 * 빈소 / 발인
 */
export function buildBugoShareText(notice, noticeUrl, options = {}) {
  const mourner = options.mourner || notice?.selected_mourner || null;
  const honorific = formatDeceasedHonorific(notice?.deceased_name);
  const parlor = formatParlorLine(notice);
  const funeral = formatFuneralDateLine(notice);
  const closing =
    notice?.notice_message?.trim() ||
    DEFAULT_BUGO_CLOSING;

  const titleHonorific = formatDeceasedTitleHonorific(notice?.deceased_name);
  const closingLines = breakKoreanMemorialLines(closing, { maxLen: 14 });

  const lines = [
    `${honorific}께서`,
    "별세하심에",
    "아래와 같이",
    "부고를 보내드립니다.",
    "",
    `■ ${titleHonorific} 부고 ■`,
    noticeUrl || "",
    "",
    ...closingLines,
    "",
  ];

  if (parlor) lines.push(`빈소: ${parlor}`);
  if (funeral) lines.push(`발인: ${funeral}`);

  // 상세 옵션 (관리자 미리보기 등에서 필요할 때만)
  if (options.detailed) {
    if (notice?.burial_info) lines.push(`장지: ${notice.burial_info}`);
    if (notice?.funeral_hall_address) lines.push(`주소: ${notice.funeral_hall_address}`);
    if (notice?.funeral_hall_phone) lines.push(`전화: ${notice.funeral_hall_phone}`);
    if (mourner) {
      const accountLine = formatMournerAccountLine(mourner);
      if (accountLine) {
        lines.push("");
        lines.push(accountLine);
      }
    } else if (notice?.chief_mourners) {
      lines.push("");
      lines.push("상주");
      lines.push(String(notice.chief_mourners).trim());
    }
    if (notice?.contact_name || notice?.contact_phone) {
      lines.push(
        `연락: ${[notice.contact_name, notice.contact_phone].filter(Boolean).join(" · ")}`
      );
    }
  }

  return lines.filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n").trim();
}
