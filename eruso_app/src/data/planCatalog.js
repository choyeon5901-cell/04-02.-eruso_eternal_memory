/**
 * 요금제 UI 표시 정책 — 웹 package-selector-top / planCatalog 와 동기화
 */
export const PLAN_ORDER = ["free", "preserve", "share", "eternal"];

export const PLAN_CODES = {
  free: "FREE",
  preserve: "PRESERVE",
  share: "SHARE",
  eternal: "ETERNAL",
};

export const DEFAULT_PRICES = {
  free: 0,
  preserve: 9900,
  share: 29900,
  eternal: 39000,
};

export const DEFAULT_CYCLES = {
  free: "free",
  preserve: "yearly",
  share: "yearly",
  eternal: "yearly",
};

export const PLAN_FEATURE_KEYS = {
  free: ["f1", "f2", "f3", "f4", "f5"],
  preserve: ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11"],
  share: ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11"],
  eternal: ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"],
};

export const PLAN_META_KEYS = {
  free: { badgeKey: "badgeFree", highlight: false, darkCard: false },
  preserve: { badgeKey: "badgePaid", highlight: false, darkCard: false },
  share: { badgeKey: "badgePaid", highlight: true, darkCard: false },
  eternal: { badgeKey: "badgePaid", highlight: false, darkCard: true },
};

/** API plan_id → 로컬 id */
export function normalizePlanId(raw) {
  const id = String(raw?.plan_id || raw?.id || raw?.code || "").toLowerCase();
  if (PLAN_ORDER.includes(id)) return id;
  const upper = String(raw?.code || raw?.plan_id || "").toUpperCase();
  const map = { FREE: "free", PRESERVE: "preserve", SHARE: "share", ETERNAL: "eternal" };
  return map[upper] || id;
}
