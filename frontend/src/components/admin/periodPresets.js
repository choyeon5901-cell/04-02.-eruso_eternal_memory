/** 관리 화면 공통 기간 검색 — 대시보드와 동일 */
export const ADMIN_PERIOD_PRESETS = [
  { key: "today", label: "금일" },
  { key: "yesterday", label: "전일" },
  { key: "3", label: "3일" },
  { key: "this_month", label: "당월" },
  { key: "last_month", label: "전월" },
  { key: "7", label: "7일" },
  { key: "14", label: "14일" },
  { key: "30", label: "30일" },
];

/** 1행 좌측 3칸: 금일 · 전일 · 3일 */
export const ADMIN_PERIOD_PRESET_ROW1_KEYS = ["today", "yesterday", "3"];
/** 2행 좌측 3칸: 7일 · 14일 · 30일 */
export const ADMIN_PERIOD_PRESET_ROW2_KEYS = ["7", "14", "30"];
/** 4열 상하: 당월 · 전월 */
export const ADMIN_PERIOD_PRESET_MONTH_KEYS = ["this_month", "last_month"];

/** @deprecated 5칸 1행 분할용. 상하 배열 레이아웃에서는 ROW1+MONTH 사용 */
export const ADMIN_PERIOD_PRESET_PRIMARY_KEYS = [
  ...ADMIN_PERIOD_PRESET_ROW1_KEYS,
  ...ADMIN_PERIOD_PRESET_MONTH_KEYS,
];

export const ADMIN_PERIOD_DEFAULT_KEY = "14";

export function toYmd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function rangeForAdminPreset(key) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const k = String(key || "");

  if (k === "today") {
    const y = toYmd(today);
    return { from: y, to: y };
  }
  if (k === "yesterday") {
    const prev = new Date(today);
    prev.setDate(prev.getDate() - 1);
    const y = toYmd(prev);
    return { from: y, to: y };
  }
  if (k === "this_month" || k === "month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: toYmd(start), to: toYmd(today) };
  }
  if (k === "last_month") {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: toYmd(start), to: toYmd(end) };
  }
  if (k === "all") {
    return { from: "2000-01-01", to: toYmd(today) };
  }

  const daysMap = { 3: 3, "3d": 3, 7: 7, "7d": 7, 14: 14, "14d": 14, 30: 30, "30d": 30 };
  const days = daysMap[k];
  if (days) {
    const start = new Date(today);
    start.setDate(today.getDate() - (days - 1));
    return { from: toYmd(start), to: toYmd(today) };
  }
  return { from: "", to: "" };
}
