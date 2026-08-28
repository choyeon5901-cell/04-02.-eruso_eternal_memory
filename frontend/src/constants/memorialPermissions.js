/**
 * 추모관 콘텐츠 탭 권한 — 요금제별 허용 범위 (backend memorial_permissions.py 와 동기화)
 *
 * FREE(3개월 체험): 전 기능 개방 — 수량 한도는 백엔드 usage gate
 */
export const FREE_BASE_TABS = new Set(["photo", "guestbook", "message", "schedule"]);
export const PRESERVE_BASE_TABS = new Set(["photo", "guestbook", "message", "schedule"]);
export const PREMIUM_TABS = new Set(["service", "pack", "video", "render", "avatar"]);
export const SHARE_MAX_PREMIUM_GRANTS = 4;

export const PERMISSION_TAB_ORDER = [
  "message", "photo", "schedule", "guestbook",
  "service", "pack", "video", "render", "avatar",
];

export const PLAN_PERMISSION_SUMMARY = {
  FREE: "3개월 무료 체험 — 전 기능 이용 (추모관·사진·방명록 수량 한도 적용)",
  PRESERVE: "사진갤러리 · 방명록 · 추모 메시지 · 추모 일정",
  SHARE: "보존 플랜 + 프리미엄 기능 최대 4개 (관리자 선택)",
  ETERNAL: "보존 플랜 + 프리미엄 기능 전체 (관리자 선택)",
};

export const PLAN_LABELS = {
  FREE: "무료 체험",
  PRESERVE: "기억의 보존",
  SHARE: "기억의 공유",
  ETERNAL: "기억의 영속",
};

export function normalizePlanCode(planCode) {
  const code = String(planCode || "FREE").trim().toUpperCase();
  return PLAN_LABELS[code] ? code : "FREE";
}

export function isTabAllowedForTier(tabId, planCode) {
  const code = normalizePlanCode(planCode);
  if (PRESERVE_BASE_TABS.has(tabId)) return true;
  if (PREMIUM_TABS.has(tabId)) {
    return code === "FREE" || code === "SHARE" || code === "ETERNAL";
  }
  return false;
}

export function defaultEnabledForTier(tabId, planCode) {
  const code = normalizePlanCode(planCode);
  // 무료 체험: 허용된 탭은 기본 ON
  if (code === "FREE") return isTabAllowedForTier(tabId, code);
  if (code === "PRESERVE" || code === "SHARE" || code === "ETERNAL") {
    return PRESERVE_BASE_TABS.has(tabId);
  }
  return false;
}

/** 서버/레거시 응답을 요금제 기준으로 재정렬 — tier_locked 탭은 항상 비활성 */
export function applyTierClamp(permissions, planCode) {
  const code = normalizePlanCode(planCode);
  const maxPremium = code === "SHARE"
    ? SHARE_MAX_PREMIUM_GRANTS
    : (code === "ETERNAL" || code === "FREE" ? PREMIUM_TABS.size : 0);

  let premiumEnabled = 0;
  const sorted = [...(permissions || [])].sort(
    (a, b) => PERMISSION_TAB_ORDER.indexOf(a.tab_id) - PERMISSION_TAB_ORDER.indexOf(b.tab_id)
  );

  return sorted.map((perm) => {
    const tabId = perm.tab_id;
    const tierAllowed = isTabAllowedForTier(tabId, code);
    const isPremium = PREMIUM_TABS.has(tabId);
    const tierLocked = !tierAllowed;

    let isEnabled = false;
    if (!tierLocked) {
      if (code === "FREE" || code === "ETERNAL") {
        // 무료 체험·영속: 전 기능 ON (서버/레거시 잠금 무시)
        isEnabled = true;
        if (isPremium) premiumEnabled += 1;
      } else {
        const requested = Boolean(perm.is_enabled);
        if (isPremium) {
          if (requested && premiumEnabled < maxPremium) {
            isEnabled = true;
            premiumEnabled += 1;
          }
        } else {
          isEnabled = requested !== false && defaultEnabledForTier(tabId, code);
        }
      }
    }

    return {
      ...perm,
      is_premium: isPremium,
      is_tier_allowed: tierAllowed,
      tier_locked: tierLocked,
      is_enabled: isEnabled,
    };
  });
}

export function countEnabledPremium(permissions) {
  if (!permissions) return 0;
  const list = Array.isArray(permissions) ? permissions : Object.values(permissions);
  return list.filter((p) => p.is_premium && p.is_enabled).length;
}

export function normalizePermissionsPayload(data) {
  if (!data) {
    return {
      planCode: "FREE",
      planLabel: PLAN_LABELS.FREE,
      permissionSummary: PLAN_PERMISSION_SUMMARY.FREE,
      maxPremiumGrants: PREMIUM_TABS.size,
      permissions: applyTierClamp([], "FREE"),
    };
  }

  let planCode = "FREE";
  let planLabel = PLAN_LABELS.FREE;
  let permissionSummary = PLAN_PERMISSION_SUMMARY.FREE;
  let maxPremiumGrants = 0;
  let permissions = [];

  if (Array.isArray(data)) {
    permissions = data;
  } else {
    planCode = data.plan_code || "FREE";
    planLabel = data.plan_label || PLAN_LABELS[planCode] || planCode;
    permissionSummary = data.permission_summary || PLAN_PERMISSION_SUMMARY[planCode] || "";
    maxPremiumGrants = data.max_premium_grants ?? 0;
    permissions = data.permissions || [];
  }

  const code = normalizePlanCode(planCode);
  const clamped = applyTierClamp(permissions, code);
  return {
    planCode: code,
    planLabel: planLabel || PLAN_LABELS[code],
    permissionSummary: permissionSummary || PLAN_PERMISSION_SUMMARY[code] || "",
    maxPremiumGrants: maxPremiumGrants || (
      code === "FREE" || code === "ETERNAL"
        ? PREMIUM_TABS.size
        : (code === "SHARE" ? SHARE_MAX_PREMIUM_GRANTS : 0)
    ),
    permissions: clamped,
  };
}

export function permissionsToSavePayload(permissions) {
  return (permissions || []).map((p) => ({
    tab_id: p.tab_id,
    is_enabled: p.tier_locked ? false : Boolean(p.is_enabled),
  }));
}
