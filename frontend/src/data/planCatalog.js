/** 요금제 UI 표시 정책 (백엔드 pricing.py와 동기화) */
export const PLAN_ORDER = ["FREE", "PRESERVE", "SHARE", "ETERNAL"];

/** 비교표·게이트와 동기 */
export const PLAN_FEATURES = {
  FREE: {
    memorial_rooms: 1,
    photos: 1,
    videos: 1,
    guestbook: 5,
    family_free_seats: 1,
    family_seat_extra_krw: 0,
    room_extra_krw: 0,
    storage_mb: 0,
  },
  PRESERVE: {
    memorial_rooms: 1,
    photos: 5,
    videos: 1,
    guestbook: 100,
    family_free_seats: 0,
    family_seat_extra_krw: 15000,
    room_extra_krw: 4000,
    storage_mb: 500,
    anniversary_alert_extra_krw: 5000,
  },
  SHARE: {
    memorial_rooms: 3,
    photos: 100,
    videos: 2,
    guestbook: 1000,
    family_free_seats: 2,
    family_seat_extra_krw: 10000,
    room_extra_krw: 2000,
    storage_mb: 1024,
  },
  ETERNAL: {
    memorial_rooms: 5,
    photos: 9999999,
    videos: 3,
    guestbook: 9999999,
    family_free_seats: 2,
    family_seat_extra_krw: 10000,
    room_extra_krw: 500,
    storage_mb: 2048,
  },
};

export const PREMIUM_FEATURES_HELP = {
  SHARE:
    "디지털 헌화, 추모 음악, 공동 운영, 기일 알림을 이용할 수 있습니다.",
  ETERNAL:
    "디지털 헌화, 추모 음악, 공동 운영, 기일 알림, 데이터 다운로드, 우선 고객 지원, 추모 대화 등 프리미엄 기능을 모두 이용할 수 있습니다.",
};

export const PLAN_CATALOG = {
  FREE: {
    code: "FREE",
    name: "무료 체험",
    price_krw: 0,
    period_days: 90,
    price_label: "0원/3개월 체험",
    price_sub: "3개월 무료 체험 · 전 기능 · 체험 종료 후 계정 유지",
    is_paid: false,
    member_type: "무료체험",
    grade_label: "무료체험",
    medal: null,
    grade_style: {
      color: "#64748b",
      border: "#94a3b8",
      background: "rgba(148,163,184,0.14)",
    },
    features: { ...PLAN_FEATURES.FREE },
    highlights: [
      "3개월 무료 체험",
      "전 기능 이용 가능",
      "추모관 1개 · 사진 1장 · 영상 1개 · 방명록 5건",
      "가족 1명 무료",
      "한도 초과 시 포인트·유료 요금제",
    ],
  },
  PRESERVE: {
    code: "PRESERVE",
    name: "기억의 보존",
    price_krw: 9900,
    period_days: 365,
    price_label: "9,900원/년",
    price_sub: "1년 사용권",
    is_paid: true,
    member_type: "유료",
    grade_label: "시작등급",
    medal: "동",
    grade_style: {
      color: "#8B5A2B",
      border: "#CD7F32",
      background: "rgba(205,127,50,0.16)",
    },
    features: { ...PLAN_FEATURES.PRESERVE },
    highlights: [
      "1년 사용권",
      "추모공간 1개 외 추가 시 4,000원/EA",
      "가족 추가 시 15,000원/명",
      "사진 5장",
      "추모영상 1컷",
      "방명록 100건",
      "자동백업",
      "추모메시지",
      "추모일정",
      "기일알림서비스 5,000원",
      "용량제한 통합 500MB",
    ],
  },
  SHARE: {
    code: "SHARE",
    name: "기억의 공유",
    price_krw: 29900,
    period_days: 365,
    price_label: "29,900원/년",
    price_sub: "1년 사용권",
    is_paid: true,
    member_type: "유료",
    popular: true,
    grade_label: "공유등급",
    medal: "은",
    grade_style: {
      color: "#4B5563",
      border: "#A8A9AD",
      background: "rgba(168,169,173,0.22)",
    },
    features: { ...PLAN_FEATURES.SHARE },
    highlights: [
      "1년 사용권",
      "추모공간 3개 외 추가 시 2,000원/EA",
      "사진 100장",
      "추모영상 2컷",
      "방명록 1,000건",
      "기본 2명 외 가족 추가 시 10,000원/명",
      {
        text: "프리미엄 기능 4개",
        helpTitle: "프리미엄 기능",
        help: PREMIUM_FEATURES_HELP.SHARE,
      },
      "공동운영",
      "기일알림",
      "자동백업",
      "용량제한 통합 1GB",
    ],
  },
  ETERNAL: {
    code: "ETERNAL",
    name: "기억의 영속",
    price_krw: 39000,
    period_days: 365,
    price_label: "39,000원/년",
    price_sub: "1년 사용권",
    is_paid: true,
    member_type: "유료",
    premium: true,
    grade_label: "영속등급",
    medal: "금",
    grade_style: {
      color: "var(--eruso-gold-700, #9a7b3c)",
      border: "var(--eruso-gold-600, #c7a65b)",
      background: "rgba(199,166,91,0.18)",
    },
    features: { ...PLAN_FEATURES.ETERNAL },
    highlights: [
      "1년 사용권",
      "신규기능 우선 이용권",
      "추모공간 5개 외 추가 시 500원/EA",
      "사진 무제한 (통합 2GB 제한)",
      "추모영상 3컷",
      "방명록 무제한 (통합 2GB 제한)",
      "용량제한 통합 2GB",
      {
        text: "프리미엄 기능 전체",
        helpTitle: "프리미엄 기능",
        help: PREMIUM_FEATURES_HELP.ETERNAL,
      },
    ],
  },
};

/** 헤더/마이페이지 등급 뱃지 표시용 — 메달 문구 없이 색감만 동·은·금 */
export function getPlanGradeBadge(planCode) {
  const code = String(planCode || "FREE").toUpperCase();
  const plan = PLAN_CATALOG[code] || PLAN_CATALOG.FREE;
  return {
    code: plan.code,
    label: plan.grade_label || "무료체험",
    shortLabel: plan.grade_label || "무료체험",
    medal: plan.medal,
    isFree: !plan.is_paid,
    style: plan.grade_style || PLAN_CATALOG.FREE.grade_style,
  };
}

const FREE_ACCOUNT_NOTE =
  "단, 무료는 사용권한만 제한, 계정은 유지 됩니다.";

/** 구독 API 응답 → 사용기한 표기 (무료 체험 포함) */
export function formatSubscriptionUsagePeriod(sub) {
  if (!sub?.expires_at) return null;
  const expiresYear = Number(String(sub.expires_at).slice(0, 4));
  if (expiresYear >= 9999) return null;
  const dateLabel = String(sub.expires_at).slice(0, 10);
  const code = String(sub.plan_code || "FREE").toUpperCase();
  if (code === "FREE") {
    return {
      label: "사용기한",
      priceLabel: "무료",
      untilLabel: `${dateLabel}까지`,
      note: FREE_ACCOUNT_NOTE,
    };
  }
  return {
    label: "사용기한",
    priceLabel: sub.plan_name || code,
    untilLabel: `${dateLabel}까지`,
    note: null,
  };
}

export const PLAN_LIST = PLAN_ORDER.map((code) => ({ ...PLAN_CATALOG[code] }));

/** 추모영상(배경영상) 컷 한도 — backend pricing.py videos 와 동기화 */
export const PLAN_VIDEO_LIMITS = {
  FREE: 1,
  PRESERVE: 1,
  SHARE: 2,
  ETERNAL: 3,
};

export function getPlanVideoLimit(planCode) {
  const code = String(planCode || "FREE").toUpperCase();
  return PLAN_VIDEO_LIMITS[code] || 1;
}

/** API 응답이 구버전이어도 UI 표시는 카탈로그 기준으로 고정 */
export function mergePlansForDisplay(apiPlans) {
  const apiByCode = Object.fromEntries((apiPlans || []).map((p) => [p.code, p]));
  return PLAN_ORDER.map((code) => {
    const api = apiByCode[code] || {};
    const canon = PLAN_CATALOG[code];
    const featCanon = PLAN_FEATURES[code] || {};
    const featApi = api.features || {};
    return {
      ...api,
      ...canon,
      features: {
        ...featCanon,
        ...featApi,
        memorial_rooms: featCanon.memorial_rooms ?? featApi.memorial_rooms,
        family_free_seats: featCanon.family_free_seats ?? featApi.family_free_seats ?? 0,
        family_seat_extra_krw:
          featCanon.family_seat_extra_krw ?? featApi.family_seat_extra_krw ?? 0,
        room_extra_krw: featCanon.room_extra_krw ?? featApi.room_extra_krw ?? 0,
        storage_mb: featCanon.storage_mb ?? featApi.storage_mb ?? 0,
      },
      highlights: canon.highlights,
    };
  });
}
