/**
 * PricingPage.js — 요금제 비교 & 포인트 안내 화면
 * 경로: /pricing
 *
 * 디자인 원칙:
 *   - var(--eruso-*) 토큰 100% 사용, hex 하드코딩 금지
 *   - 이모지 사용 금지
 *   - shimmer 스켈레톤 사용 (스피너 금지)
 *   - 경어체, 명령형 금지
 *   - aria-label / role 접근성 필수
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import API from "../api";
import { getCurrentUser } from "../auth";
import { formatSubscriptionUsagePeriod, mergePlansForDisplay } from "../data/planCatalog";
import { useAppConfirm } from "../components/ConfirmModal";
import AppBackHomeNav from "../components/AppBackHomeNav";
import AppBreadcrumb from "../components/AppBreadcrumb";
import UserHelpTip from "../components/UserHelpTip";
import UserSiteChrome from "../components/UserSiteChrome";
import { MEMBER_LOGIN_PATH } from "../config/softLaunch";
import "../theme.css";

function resolveDisplayName(user) {
  if (!user) return "사용자";
  const raw = String(user?.name || "").trim();
  const loginId = String(user?.login_id || user?.username || "").trim();
  const bad = /^(이루소|eruso|eruso님|관리자|admin)$/i;
  if (raw && !raw.startsWith("aes256gcm:") && !bad.test(raw)) return raw;
  return loginId || "사용자";
}

/* ─── 토큰 별칭 ─── */
const T = {
  cream:    "var(--eruso-cream-50)",
  navy900:  "var(--eruso-navy-900)",
  navy700:  "var(--eruso-navy-700)",
  navy100:  "var(--eruso-navy-100)",
  gold600:  "var(--eruso-gold-600)",
  gold700:  "var(--eruso-gold-700)",
  gold100:  "var(--eruso-gold-100)",
  ink900:   "var(--eruso-ink-900)",
  ink600:   "var(--eruso-ink-600)",
  ink500:   "var(--eruso-ink-500)",
  ink400:   "var(--eruso-ink-400)",
  ink200:   "var(--eruso-ink-200)",
  danger:   "var(--eruso-danger)",
  font:     "var(--eruso-font-sans)",
  rSm:      "var(--eruso-r-sm)",
  rMd:      "var(--eruso-r-md)",
  rLg:      "var(--eruso-r-lg)",
  rXl:      "var(--eruso-r-xl)",
  rFull:    "var(--eruso-r-full)",
  shadowMd: "var(--eruso-shadow-md)",
  shadowLg: "var(--eruso-shadow-lg)",
  shadowGold: "var(--eruso-shadow-gold)",
};

/* ─── 비교표 행 정의 ─── */
const UNLIMITED_THRESHOLD = 9_999_999;
const fmtLimit = (v, unit) => (v >= UNLIMITED_THRESHOLD ? "무제한" : unit === "건" && v >= 10000 ? `${(v / 10000).toFixed(0)}만${unit}` : `${v.toLocaleString()}${unit}`);

const isFreePlan = (plan) => String(plan?.code || "").toUpperCase() === "FREE";

/** FREE: 지원 기능·한도는 '무료체험기간 한정' 표기. 미지원은 '미지원' */
const fmtTrialLimit = (v, unit, plan) => {
  const base = fmtLimit(v, unit);
  return isFreePlan(plan) ? `${base} (무료체험기간 한정)` : base;
};
const fmtTrialBool = (v, plan) => {
  if (!v) return "미지원";
  return isFreePlan(plan) ? "무료체험기간 한정" : "지원";
};
const fmtTrialVideo = (v, plan) => {
  const base = `${v}컷`;
  return isFreePlan(plan) ? `${base} (무료체험기간 한정)` : base;
};

const COMPARE_ROWS = [
  { group: "공간", label: "추모공간",    key: "memorial_rooms", format: (v, plan) => fmtTrialLimit(v, "개", plan) },
  { group: "미디어", label: "사진",       key: "photos",         format: (v, plan) => fmtTrialLimit(v, "장", plan) },
  { group: "미디어", label: "추모영상",   key: "videos",         format: (v, plan) => fmtTrialVideo(v, plan) },
  { group: "공간", label: "방명록",     key: "guestbook",      format: (v, plan) => fmtTrialLimit(v, "건", plan) },
  { group: "운영", label: "자동 백업",  key: "auto_backup",    format: (v) => (v ? "지원" : "미지원") },
  { group: "운영", label: "공동 운영",  key: "co_management",  format: (v) => (v ? "지원" : "미지원") },
  { group: "운영", label: "기일 알림",  key: "anniversary_alert", format: (v, plan) => fmtTrialBool(v, plan) },
  { group: "감성", label: "디지털 헌화", key: "digital_flower", format: (v, plan) => fmtTrialBool(v, plan) },
  { group: "감성", label: "추모 음악",  key: "memorial_music",  format: (v, plan) => fmtTrialBool(v, plan) },
  { group: "혜택", label: "데이터 다운로드", key: "data_export", format: (v, plan) => fmtTrialBool(v, plan) },
  { group: "혜택", label: "우선 고객 지원", key: "priority_support", format: (v, plan) => fmtTrialBool(v, plan) },
  {
    group: "혜택",
    label: "가족 구성",
    key: "family_free_seats",
    format: (v, plan) => {
      const code = String(plan?.code || "").toUpperCase();
      if (code === "PRESERVE") return "해당 없음 (추가 시 유료)";
      if (code === "FREE") {
        const seats = Number(v) > 0 ? Number(v) : 1;
        return `${seats.toLocaleString()}명 무료 (무료체험기간 한정)`;
      }
      if (code === "SHARE" || code === "ETERNAL") {
        const seats = Number(v) > 0 ? Number(v) : 2;
        return `기본 ${seats.toLocaleString()}명 외 추가 유료`;
      }
      return "해당 없음";
    },
    isGood: (_v, plan) => {
      const code = String(plan?.code || "").toUpperCase();
      return code === "FREE" || code === "SHARE" || code === "ETERNAL";
    },
  },
  {
    group: "혜택",
    label: "가족 추가",
    key: "family_seat_extra_krw",
    format: (v, plan) => {
      const code = String(plan?.code || "").toUpperCase();
      if (code === "FREE") return "해당 없음";
      if (code === "PRESERVE") {
        const price = Number(v) > 0 ? Number(v) : 15000;
        return `${price.toLocaleString()}원/명`;
      }
      if (code === "SHARE" || code === "ETERNAL") {
        const price = Number(v) > 0 ? Number(v) : 10000;
        return `${price.toLocaleString()}원/명`;
      }
      return "해당 없음";
    },
    isGood: (_v, plan) => {
      const code = String(plan?.code || "").toUpperCase();
      return code === "PRESERVE" || code === "SHARE" || code === "ETERNAL";
    },
  },
  {
    group: "공간",
    label: "추모공간 추가",
    key: "room_extra_krw",
    format: (v, plan) => {
      const code = String(plan?.code || "").toUpperCase();
      if (code === "FREE") return "해당 없음";
      const price = Number(v) > 0 ? Number(v) : 0;
      if (!price) return "해당 없음";
      return `${price.toLocaleString()}원/EA`;
    },
    isGood: (v) => Number(v) > 0,
  },
  {
    group: "공간",
    label: "용량 제한",
    key: "storage_mb",
    format: (v, plan) => {
      const code = String(plan?.code || "").toUpperCase();
      if (code === "FREE") return "체험 한도 내";
      const mb = Number(v) || 0;
      if (mb >= 1024) return `통합 ${(mb / 1024).toFixed(0)}GB`;
      if (mb > 0) return `통합 ${mb}MB`;
      return "—";
    },
    isGood: (v) => Number(v) > 0,
  },
];

const COMPARE_GROUPS = ["공간", "미디어", "운영", "감성", "혜택"];

/* 포인트 개별 구매 — backend/app/constants/pricing.py · PRD 2026-08-07 동기 */
const POINT_PHOTO = [
  { code: "PHOTO_5",   qty: 5,   price: 1000 },
  { code: "PHOTO_10",  qty: 10,  price: 1800 },
  { code: "PHOTO_50",  qty: 50,  price: 7500 },
  { code: "PHOTO_100", qty: 100, price: 12000 },
];
const POINT_GUEST = [
  { code: "GUEST_50",    qty: "50건",     price: 1000 },
  { code: "GUEST_100",   qty: "100건",    price: 1800 },
  { code: "GUEST_1000",  qty: "1,000건",  price: 5000 },
  { code: "GUEST_10000", qty: "10,000건", price: 15000 },
];
const POINT_RESTORE = [
  { code: "enhance", qty: "선명 복원", price: 800 },
  { code: "color",   qty: "컬러 복원", price: 1200 },
  { code: "vintage", qty: "빈티지",   price: 500 },
  { code: "bw",      qty: "흑백",     price: 500 },
];
const POINT_CHARGE = [
  { code: "CHARGE_1000",  qty: "1,000P",  price: 1000 },
  { code: "CHARGE_3000",  qty: "3,000P",  price: 3000 },
  { code: "CHARGE_5000",  qty: "5,000P",  price: 5000 },
  { code: "CHARGE_10000", qty: "10,000P", price: 10000 },
];
const POINT_ROOM = [
  { code: "ROOM_1", qty: "추모관 1개 (요금제별)", price: 2000 },
];
const POINT_FAMILY = [
  { code: "FAMILY_1", qty: "가족 좌석 1명 (요금제별)", price: 10000 },
];

const FAQ_LIST = [
  {
    q: "요금제는 언제부터 적용되나요?",
    a: "결제 완료 즉시 적용됩니다. 기억의 보존·공유·영속 모두 결제일로부터 1년 이용권입니다.",
  },
  {
    q: "포인트와 요금제는 함께 사용할 수 있나요?",
    a: "네. 요금제 기본 한도를 초과할 경우 보유 포인트로 사진·방명록·추모관을 추가하거나 AI 복원을 이용할 수 있습니다. 사진·방명록 세트는 최소 1,000원, 추모관 추가는 요금제별(보존 4,000원 · 공유 2,000원 · 영속 500원)입니다.",
  },
  {
    q: "포인트 충전과 사진·방명록 팩의 차이는?",
    a: "충전(CHARGE)은 잔액에 포인트를 넣는 것이고, 사진·방명록·추모관 팩은 해당 한도를 바로 늘리는 상품입니다. 충전도 카드·이체로, 팩은 카드·이체 또는 보유 포인트로 결제할 수 있습니다.",
  },
  {
    q: "하위 요금제로 변경하면 데이터가 삭제되나요?",
    a: "데이터는 삭제되지 않습니다. 현재 구독 기간이 만료된 이후 하위 플랜으로 전환되며, 한도 초과분은 포인트를 통해 유지하실 수 있습니다.",
  },
  {
    q: "가족 구성 한도를 초과하면 어떻게 하나요?",
    a: "무료 체험은 1명 무료(체험기간 한정)입니다. 보존은 추가 시 15,000원/명, 공유·영속은 기본 2명 외 추가 시 10,000원/명입니다.",
  },
  {
    q: "이용권 만료 전에 알림을 받을 수 있나요?",
    a: "네. 1년 이용권은 만료 1개월 전부터 이메일로 주 1회 안내를 보내 드립니다. 결제일 기준으로 이용 기간이 산정됩니다.",
  },
  {
    q: "포인트 유효기간이 지나면 어떻게 되나요?",
    a: "포인트는 충전일로부터 1년 후 자동 만료됩니다. 만료 30일 전에 알림을 보내 드립니다.",
  },
];

/* ─── Shimmer 스켈레톤 ─── */
function Skeleton({ w = "100%", h = 24, r = "var(--eruso-r-sm)" }) {
  return (
    <div
      aria-hidden="true"
      className="eruso-skeleton"
      style={{ width: w, height: h, borderRadius: r }}
    />
  );
}

/* ─── 플랜 카드 ─── */
function PlanCard({ plan, onSelect, loading, usagePeriod, isCurrentPlan }) {
  const isPopular  = plan.popular;
  const isPremium  = plan.premium;
  const isFree     = plan.price_krw === 0;

  const cardStyle = isPremium
    ? {
        background: "linear-gradient(160deg, var(--eruso-navy-900) 0%, var(--eruso-navy-700) 100%)",
        border: "1px solid rgba(199,166,91,0.35)",
        color: "rgba(245,241,232,0.92)",
      }
    : isPopular
    ? {
        background: "var(--eruso-cream-50)",
        border: "2px solid var(--eruso-gold-600)",
        boxShadow: "var(--eruso-shadow-gold), var(--eruso-shadow-lg)",
      }
    : {
        background: "var(--eruso-bg-elev)",
        border: "var(--eruso-border-soft)",
      };

  const textColor      = isPremium ? "rgba(245,241,232,0.92)"  : T.ink900;
  const subColor       = isPremium ? "rgba(245,241,232,0.60)"  : T.ink500;
  const dividerColor   = isPremium ? "rgba(199,166,91,0.30)"   : T.ink200;
  const featureColor   = isPremium ? "rgba(245,241,232,0.80)"  : T.ink600;

  return (
    <article
      role="article"
      aria-label={`${plan.name} 요금제`}
      style={{
        borderRadius: T.rXl,
        boxShadow: T.shadowMd,
        padding: "32px 28px",
        display: "flex",
        flexDirection: "column",
        gap: 20,
        width: "100%",
        minWidth: 0,
        maxWidth: "none",
        height: "100%",
        boxSizing: "border-box",
        transition: "transform 0.2s var(--eruso-ease), box-shadow 0.2s var(--eruso-ease)",
        fontFamily: T.font,
        ...cardStyle,
      }}
    >
      {/* 배지 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: "0.12em", textTransform: "uppercase", color: isPremium ? "var(--eruso-gold-400)" : T.gold700 }}>
          {isPremium ? "premium" : isPopular ? "most popular" : isFree ? "starter" : "standard"}
        </span>
        {isPopular && (
          <span className="badge badge-gold" style={{ fontSize: 11 }}>인기</span>
        )}
        {isPremium && (
          <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: T.rFull, background: "rgba(199,166,91,0.20)", color: "var(--eruso-gold-400)", border: "1px solid rgba(199,166,91,0.35)", fontWeight: 600 }}>
            영속
          </span>
        )}
      </div>

      {/* 이름 + 가격 */}
      <div>
        <h3 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 700, color: textColor, letterSpacing: "-0.014em" }}>
          {plan.name}
        </h3>
        <div style={{ fontSize: 32, fontWeight: 700, color: isPremium ? "var(--eruso-gold-400)" : T.navy700, letterSpacing: "-0.022em", lineHeight: 1 }}>
          {plan.price_krw === 0 ? "무료" : `${plan.price_krw.toLocaleString()}원`}
        </div>
        <div style={{ marginTop: 4, fontSize: 13, color: subColor }}>
          {plan.price_sub}
        </div>
        {isFree && usagePeriod && (
          <div
            style={{
              marginTop: 10,
              padding: "10px 12px",
              borderRadius: T.rSm,
              background: isPremium ? "rgba(255,255,255,0.06)" : "rgba(148,163,184,0.12)",
              border: `1px solid ${isPremium ? "rgba(199,166,91,0.25)" : "rgba(148,163,184,0.28)"}`,
              textAlign: "left",
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 600, color: isPremium ? "rgba(245,241,232,0.55)" : T.ink500, marginBottom: 4 }}>
              {usagePeriod.label}
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: isPremium ? "var(--eruso-gold-400)" : T.navy700 }}>
              {usagePeriod.priceLabel} · {usagePeriod.untilLabel}
            </div>
            {usagePeriod.note && (
              <div style={{ marginTop: 6, fontSize: 12, color: isPremium ? "rgba(245,241,232,0.62)" : T.ink500, lineHeight: 1.55 }}>
                {usagePeriod.note}
              </div>
            )}
          </div>
        )}
        {isCurrentPlan && !isFree && (
          <div style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: T.gold700 }}>
            현재 이용 중
          </div>
        )}
      </div>

      {/* 구분선 */}
      <div style={{ height: 1, background: dividerColor }} aria-hidden="true" />

      {/* 주요 특징 */}
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
        {(plan.highlights || []).map((hl, i) => {
          const item = typeof hl === "string" ? { text: hl } : (hl || {});
          const text = item.text || "";
          return (
            <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 14, color: featureColor, lineHeight: 1.5 }}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, marginTop: 2 }}>
                <circle cx="8" cy="8" r="7" stroke={isPremium ? "rgba(199,166,91,0.6)" : "var(--eruso-navy-100)"} strokeWidth="1.5" />
                <path d="M5 8l2 2 4-4" stroke={isPremium ? "var(--eruso-gold-400)" : T.navy700} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                {text}
                {item.help ? (
                  <UserHelpTip title={item.helpTitle || "안내"} size="sm">
                    <p style={{ margin: 0 }}>{item.help}</p>
                  </UserHelpTip>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>

      {/* CTA 버튼 */}
      <button
        type="button"
        disabled={loading}
        onClick={() => onSelect(plan)}
        aria-label={`${plan.name} 요금제 시작하기`}
        style={{
          width: "100%",
          marginTop: "auto",
          padding: "14px",
          border: "none",
          borderRadius: T.rSm,
          fontSize: 15,
          fontWeight: 600,
          cursor: loading ? "not-allowed" : "pointer",
          fontFamily: T.font,
          letterSpacing: "-0.008em",
          transition: "all 0.18s var(--eruso-ease)",
          ...(isFree
            ? { background: "transparent", color: isPremium ? "rgba(245,241,232,0.70)" : T.navy700, border: `1px solid ${isPremium ? "rgba(199,166,91,0.30)" : T.navy100}` }
            : isPremium
            ? { background: "var(--eruso-gold-600)", color: "#fff", boxShadow: "var(--eruso-shadow-gold)" }
            : isPopular
            ? { background: T.navy700, color: "#fff", boxShadow: T.shadowMd }
            : { background: T.navy700, color: "#fff" }),
        }}
      >
        {isFree ? "무료 체험 시작하기" : "구독하기"}
      </button>
    </article>
  );
}

/* ─── 비교표 ─── */
function CompareTable({ plans }) {
  const planCodes = (plans || []).map(p => p.code);

  return (
    <div style={{ overflowX: "auto", borderRadius: T.rLg, boxShadow: T.shadowMd }}>
      <table
        role="table"
        style={{ width: "100%", borderCollapse: "collapse", fontFamily: T.font, background: "var(--eruso-bg-elev)" }}
      >
        <caption className="visually-hidden">요금제 상세 비교표</caption>
        <thead>
          <tr style={{ background: T.navy900 }}>
            <th scope="col" style={{ padding: "16px 20px", textAlign: "left", fontSize: 13, color: "rgba(245,241,232,0.70)", fontWeight: 500, borderBottom: "1px solid rgba(255,255,255,0.10)" }}>
              기능
            </th>
            {(plans || []).map(p => (
              <th key={p.code} scope="col" style={{ padding: "16px 20px", textAlign: "center", fontSize: 14, color: p.popular ? "var(--eruso-gold-400)" : "rgba(245,241,232,0.92)", fontWeight: 600, borderBottom: "1px solid rgba(255,255,255,0.10)" }}>
                {p.name}
                {p.popular && <span style={{ display: "block", fontSize: 11, color: "var(--eruso-gold-400)", fontWeight: 400, marginTop: 2 }}>인기</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE_GROUPS.map(group => (
            <>
              <tr key={`g-${group}`} style={{ background: "var(--eruso-cream-100)" }}>
                <td colSpan={(plans || []).length + 1} style={{ padding: "10px 20px", fontSize: 12, fontWeight: 600, color: T.gold700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  {group}
                </td>
              </tr>
              {COMPARE_ROWS.filter(r => r.group === group).map((row, ri) => (
                <tr key={row.key} style={{ background: ri % 2 === 0 ? "var(--eruso-bg-elev)" : "var(--eruso-cream-50)" }}>
                  <td style={{ padding: "14px 20px", fontSize: 14, color: T.ink700, borderBottom: `1px solid ${T.ink200}` }}>
                    {row.label}
                  </td>
                  {(plans || []).map(p => {
                    const val = p.features?.[row.key];
                    const text =
                      typeof row.format === "function" && row.format.length >= 2
                        ? row.format(val, p)
                        : val !== undefined
                          ? row.format(val)
                          : "—";
                    const isGood = row.isGood
                      ? row.isGood(val, p)
                      : val === true || (typeof val === "number" && val > 0);
                    return (
                      <td key={p.code} style={{ padding: "14px 20px", textAlign: "center", fontSize: 14, borderBottom: `1px solid ${T.ink200}`, color: isGood ? T.navy700 : T.ink400, fontWeight: isGood ? 600 : 400 }}>
                        {text}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── FAQ 아코디언 ─── */
function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState(null);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {FAQ_LIST.map((item, i) => {
        const isOpen = openIdx === i;
        return (
          <div key={i} style={{ borderRadius: T.rMd, overflow: "hidden", border: `1px solid ${T.ink200}`, background: "var(--eruso-bg-elev)", boxShadow: T.shadowMd }}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIdx(isOpen ? null : i)}
              style={{ width: "100%", padding: "18px 22px", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", cursor: "pointer", fontFamily: T.font, textAlign: "left" }}
            >
              <span style={{ fontSize: 15, fontWeight: 600, color: T.navy900, letterSpacing: "-0.011em" }}>{item.q}</span>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0, transform: isOpen ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" }}>
                <path d="M5 7.5l5 5 5-5" stroke={T.navy700} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen && (
              <div style={{ padding: "0 22px 18px", fontSize: 14, color: T.ink600, lineHeight: 1.75, borderTop: `1px solid ${T.ink200}`, paddingTop: 14 }}>
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─── 포인트 상품 그리드 ─── */
function PointProductGrid({ items, label }) {
  return (
    <div>
      <h4 style={{ margin: "0 0 16px", fontSize: 16, fontWeight: 600, color: T.navy900, fontFamily: T.font }}>{label}</h4>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
        {items.map(item => {
          const title =
            item.label ||
            (typeof item.qty === "number"
              ? `${item.qty.toLocaleString()}장 추가`
              : String(item.qty).includes("P") || String(item.qty).includes("복원") || String(item.qty).includes("빈티지") || String(item.qty).includes("흑백")
                ? String(item.qty)
                : `${item.qty} 추가`);
          return (
          <div key={item.code} style={{ padding: "16px 20px", borderRadius: T.rMd, background: "var(--eruso-bg-elev)", border: `1px solid ${T.ink200}`, boxShadow: T.shadowMd, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: T.font }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: T.navy900 }}>{title}</div>
              <div style={{ fontSize: 12, color: T.ink500, marginTop: 3 }}>1P = 1원</div>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.gold700 }}>{item.price.toLocaleString()}원</div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── 메인 페이지 ─── */
export default function PricingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const preferPointsPay = Boolean(location.state?.preferPointsPay);
  const user = getCurrentUser();
  const [askConfirm, confirmModal] = useAppConfirm();

  const [plans,   setPlans]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState("");
  const [paying,  setPaying]  = useState(false);
  const [subscription, setSubscription] = useState(null);
  const signupFreeUpsell = typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("from") === "signup-free";

  const fetchPlans = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await API.get("/v1/plans");
      setPlans(mergePlansForDisplay(res.data.plans || []));
    } catch {
      setError("요금제 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPlans(); }, [fetchPlans]);

  useEffect(() => {
    if (!user) {
      setSubscription(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/v1/me/subscription");
        if (!cancelled) setSubscription(res.data || null);
      } catch {
        if (!cancelled) setSubscription(null);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const handleSelectPlan = useCallback(async (plan) => {
    if (!user) {
      navigate(`/signup?plan=${encodeURIComponent(plan.code || "")}`);
      return;
    }
    if (plan.price_krw === 0) {
      // FREE → 즉시 활성화
      try {
        setPaying(true);
        await API.post("/v1/me/subscription", { plan_code: "FREE" });
        navigate("/mypage", { state: { msg: "3개월 무료 체험이 활성화되었습니다." } });
      } catch {
        await askConfirm({
          title: "안내",
          message: "처리 중 오류가 발생했습니다.\n잠시 후 다시 시도해 주세요.",
          confirmLabel: "확인",
          hideCancel: true,
          variant: "info",
        });
      } finally {
        setPaying(false);
      }
      return;
    }
    // 유료 → 결제수단 선택 (포인트 결제 유도 시 paymentMethod 전달 — FREE 포함)
    navigate("/payment/subscription", {
      state: {
        plan,
        kind: "subscription",
        ...(preferPointsPay ? { paymentMethod: "points" } : {}),
      },
    });
  }, [user, navigate, preferPointsPay, askConfirm]);

  const currentPlanCode = String(subscription?.plan_code || "").toUpperCase();
  const freeUsagePeriod = currentPlanCode === "FREE"
    ? formatSubscriptionUsagePeriod(subscription)
    : null;

  // 가입 화면에서 ?plan=SHARE 등으로 넘어온 경우 해당 요금제로 바로 결제 유도
  useEffect(() => {
    if (!user || loading || !plans.length || paying) return;
    const params = new URLSearchParams(window.location.search);
    const code = (params.get("plan") || "").toUpperCase();
    if (!code || code === "FREE") return;
    const plan = plans.find((p) => p.code === code);
    if (!plan || plan.price_krw === 0) return;
    params.delete("plan");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState({}, "", next);
    handleSelectPlan(plan);
  }, [user, loading, plans, paying, handleSelectPlan]);

  const userName = resolveDisplayName(user);

  const statusBanners = (
    <>
      {signupFreeUpsell && (
        <div
          role="status"
          style={{
            margin: "0 auto",
            maxWidth: 720,
            padding: "16px 24px",
            background: "var(--eruso-gold-100)",
            borderBottom: "1px solid var(--eruso-gold-400)",
            color: T.navy900,
            fontSize: 14,
            lineHeight: 1.6,
            textAlign: "center",
          }}
        >
          회원가입이 완료되었습니다. 회원 정보는 그대로 유지됩니다.
          <strong> 기억의 보존(9,900원/년)</strong>으로 업그레이드하시면 더 넓은 추모 공간을 이용하실 수 있습니다.
        </div>
      )}

      {preferPointsPay && (
        <div
          role="status"
          style={{
            margin: "0 auto",
            maxWidth: 720,
            padding: "14px 24px",
            background: "var(--eruso-navy-100)",
            borderBottom: "1px solid var(--eruso-ink-200)",
            color: T.navy900,
            fontSize: 14,
            lineHeight: 1.6,
            textAlign: "center",
          }}
        >
          포인트 결제로 진행합니다. 요금제를 선택하면 보유 포인트로 결제됩니다. (FREE→유료 포함)
        </div>
      )}

      {freeUsagePeriod && (
        <div
          role="status"
          style={{
            margin: "0 auto",
            maxWidth: 720,
            padding: "16px 24px",
            background: "rgba(148,163,184,0.14)",
            borderBottom: "1px solid rgba(148,163,184,0.28)",
            color: T.navy900,
            fontSize: 14,
            lineHeight: 1.65,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: T.ink500, marginBottom: 4 }}>
            무료체험 · {freeUsagePeriod.label}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: T.navy700 }}>
            {freeUsagePeriod.priceLabel} · {freeUsagePeriod.untilLabel}
          </div>
          <div style={{ marginTop: 6, fontSize: 13, color: T.ink600 }}>
            {freeUsagePeriod.note}
          </div>
        </div>
      )}
    </>
  );

  const pricingBody = (
    <>
      <style>{`
        @keyframes eruso-shimmer {
          0%   { background-position: -200% center; }
          100% { background-position:  200% center; }
        }
        .eruso-skeleton {
          background: linear-gradient(90deg, var(--eruso-ink-100) 25%, var(--eruso-cream-50) 50%, var(--eruso-ink-100) 75%);
          background-size: 200% 100%;
          animation: eruso-shimmer 1.4s ease infinite;
        }
        .pricing-page {
          overflow-x: clip;
          box-sizing: border-box;
        }
        .pricing-page *, .pricing-page *::before, .pricing-page *::after { box-sizing: border-box; }
        .pricing-shell {
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 20px 64px;
          width: 100%;
        }
        .pricing-section-head {
          display: flex;
          justify-content: center;
          align-items: baseline;
          gap: 8px;
          margin-top: 40px;
          margin-bottom: 20px;
          text-align: center;
          flex-wrap: wrap;
        }
        .pricing-section-head h2 {
          font-size: 22px;
          font-weight: 600;
          color: var(--eruso-ink-900);
          margin: 0;
          letter-spacing: -0.012em;
        }
        .pricing-section-head p {
          width: 100%;
          margin: 6px 0 0;
          font-size: 14px;
          color: var(--eruso-ink-500);
          line-height: 1.55;
        }
        @media (max-width: 768px) {
          .plan-grid { grid-template-columns: 1fr !important; }
          .plan-grid > article { transform: none !important; width: 100% !important; }
          .compare-wrapper { display: none; }
          .point-grid { grid-template-columns: 1fr !important; }
        }
        .plan-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 20px;
          align-items: stretch;
          justify-items: stretch;
          width: 100%;
        }
        .plan-grid > article {
          width: 100%;
          min-width: 0;
          max-width: none;
          height: 100%;
          box-sizing: border-box;
        }
      `}</style>

      {statusBanners}

      <div className="pricing-shell">
        <section aria-label="요금제 목록">
          <div className="pricing-section-head">
            <h2>
              요금제 선택
              {!loading && plans.length > 0 && (
                <span style={{ fontWeight: 500, color: T.gold600, marginLeft: 8 }}>
                  총 {plans.length}개
                </span>
              )}
            </h2>
            <p>무료 1 · 유료 3 (기억의 보존 / 공유 / 영속)</p>
          </div>

          {loading ? (
            <div className="plan-grid">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} style={{ borderRadius: T.rXl, padding: "32px 28px", background: "var(--eruso-bg-elev)", boxShadow: T.shadowMd, display: "flex", flexDirection: "column", gap: 16, width: "100%", minWidth: 0, boxSizing: "border-box" }}>
                  <Skeleton h={16} w="60%" />
                  <Skeleton h={36} w="80%" />
                  <Skeleton h={1} />
                  <Skeleton h={14} />
                  <Skeleton h={14} />
                  <Skeleton h={14} />
                  <Skeleton h={48} />
                </div>
              ))}
            </div>
          ) : error ? (
            <div role="alert" style={{ textAlign: "center", padding: 40, color: T.danger, fontSize: 14 }}>
              {error}
              <button type="button" onClick={fetchPlans} style={{ display: "block", margin: "16px auto 0", padding: "9px 20px", border: `1px solid ${T.ink200}`, borderRadius: T.rSm, background: "none", cursor: "pointer", fontFamily: T.font, fontSize: 13, color: T.navy700 }}>
                다시 시도하기
              </button>
            </div>
          ) : (
            <div className="plan-grid">
              {plans.map((plan) => (
                <PlanCard
                  key={plan.code}
                  plan={plan}
                  onSelect={handleSelectPlan}
                  loading={paying}
                  isCurrentPlan={currentPlanCode === String(plan.code || "").toUpperCase()}
                  usagePeriod={
                    String(plan.code || "").toUpperCase() === "FREE" ? freeUsagePeriod : null
                  }
                />
              ))}
            </div>
          )}
        </section>

        {!loading && !error && plans.length > 0 && (
          <section className="compare-wrapper" aria-label="요금제 상세 비교">
            <div className="pricing-section-head">
              <h2>상세 기능 비교</h2>
            </div>
            <CompareTable plans={plans} />
          </section>
        )}

        <section aria-label="포인트 개별 구매">
          <div className="pricing-section-head">
            <h2>포인트로 개별 구매</h2>
            <p>
              한도를 초과하셨을 때, 필요한 만큼만 추가하실 수 있습니다.
              1포인트 = 1원 · 유효기간 1년 · 세트 최소 1,000원 (PRD 2026-08-07).
            </p>
          </div>
          <div className="point-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            <PointProductGrid label="포인트 충전" items={POINT_CHARGE} />
            <PointProductGrid label="추모관 추가" items={POINT_ROOM} />
            <PointProductGrid label="AI 사진 복원 (장당)" items={POINT_RESTORE} />
            <PointProductGrid label="사진 추가" items={POINT_PHOTO} />
            <PointProductGrid label="방명록 확장" items={POINT_GUEST} />
            <PointProductGrid label="가족 좌석" items={POINT_FAMILY} />
          </div>
          <p style={{ textAlign: "center", marginTop: 24, fontSize: 13, color: T.ink500, lineHeight: 1.6 }}>
            추모관 한도: 무료·보존 1개 · 공유 3개 · 영속 5개 · 초과 시 보존 4,000원 · 공유 2,000원 · 영속 500원.
            <br />
            가족 추가: 보존 15,000원/명 · 공유·영속 10,000원/명 (무료 체험은 1명 무료만).
            <br />
            온라인 제사당(성심 일반 1,100원 / 프리미엄 11,000원·1회)은 서비스 선택에서 구매합니다.
          </p>
          <div style={{ textAlign: "center", marginTop: 28 }}>
            <button
              type="button"
              aria-label="포인트 충전 페이지로 이동"
              onClick={() => navigate(user ? "/points" : MEMBER_LOGIN_PATH, { state: { from: "/points" } })}
              style={{ padding: "12px 28px", background: T.navy700, color: "#fff", border: "none", borderRadius: 2, fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: T.font, boxShadow: T.shadowMd, letterSpacing: "-0.008em" }}
            >
              포인트 충전하러 가기
            </button>
          </div>
        </section>

        <section aria-label="자주 묻는 질문">
          <div className="pricing-section-head">
            <h2>자주 묻는 질문</h2>
          </div>
          <FaqAccordion />
        </section>

        <div
          style={{
            borderRadius: 2,
            padding: "32px 28px",
            marginTop: 48,
            position: "relative",
            overflow: "hidden",
            background: "var(--eruso-gradient-navy)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: "url(/assets/bg-bokeh-candles.jpg)",
              backgroundSize: "cover",
              backgroundPosition: "center",
              opacity: 0.18,
              mixBlendMode: "screen",
            }}
          />
          <div style={{ position: "relative" }}>
            <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase", color: T.gold600, marginBottom: 10 }}>
              get started
            </div>
            <h2 style={{ fontSize: 24, fontWeight: 700, color: "var(--eruso-cream-100)", margin: "0 0 8px", lineHeight: 1.35 }}>
              지금 시작해 보세요
            </h2>
            <p style={{ fontSize: 14, color: "rgba(245,241,232,0.78)", margin: "0 0 20px", lineHeight: 1.65 }}>
              3개월 무료 체험으로 주요 기능을 경험해 보세요. (자동 백업·공동 운영은 유료 요금제)
            </p>
            <button
              type="button"
              aria-label="무료 체험 시작하기"
              onClick={() => navigate(user ? "/home" : MEMBER_LOGIN_PATH)}
              style={{ padding: "10px 24px", background: T.gold600, color: "var(--eruso-cream-50)", border: "none", borderRadius: 2, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: T.font, boxShadow: T.shadowGold }}
            >
              무료 체험 시작하기
            </button>
          </div>
        </div>
      </div>
    </>
  );

  const publicHero = (
    <div
      className="user-site-hero"
      style={{
        background: "var(--eruso-gradient-navy)",
        padding: "40px 24px 48px",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url(/assets/bg-bokeh-candles.jpg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          opacity: 0.18,
          mixBlendMode: "screen",
        }}
      />
      <div style={{ position: "relative", maxWidth: 1200, margin: "0 auto", textAlign: "center" }}>
        <div style={{ fontSize: 11, letterSpacing: "0.16em", color: "#C7A65B", fontWeight: 500, marginBottom: 8 }}>
          SERVICE PLANS
        </div>
        <h1 style={{ fontSize: "clamp(24px,3vw,34px)", fontWeight: 700, color: "var(--eruso-cream-100)", margin: "0 0 8px", letterSpacing: "-0.02em", lineHeight: 1.25 }}>
          함께 오래 기억할 수 있도록
        </h1>
        <p style={{ fontSize: 15, color: "var(--eruso-gold-600)", margin: 0, letterSpacing: "0.02em" }}>
          이루소와 함께 영원히 간직해 주세요
        </p>
      </div>
    </div>
  );

  if (user) {
    return (
      <UserSiteChrome
        activeKey="pricing"
        className="pricing-page"
        showBreadcrumb
        heroTitle={`안녕하세요, ${userName} 님`}
        heroSubtitle="요금제 선택 · 포인트 안내"
      >
        {pricingBody}
        {confirmModal}
      </UserSiteChrome>
    );
  }

  return (
    <div
      className="user-site-page pricing-page"
      style={{ minHeight: "100vh", background: T.cream, fontFamily: T.font, color: T.ink900 }}
    >
      <AppBackHomeNav
        title="요금제"
        homePath={MEMBER_LOGIN_PATH}
        extraActions={(
          <button
            type="button"
            onClick={() => navigate(MEMBER_LOGIN_PATH)}
            style={{
              height: 36,
              padding: "0 14px",
              background: "#1f3556",
              color: "#fff",
              border: "none",
              borderRadius: 2,
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: T.font,
            }}
          >
            로그인
          </button>
        )}
      />
      <div style={{ padding: "8px 20px 0" }}>
        <AppBreadcrumb variant="user" />
      </div>
      {publicHero}
      {pricingBody}
    </div>
  );
}
