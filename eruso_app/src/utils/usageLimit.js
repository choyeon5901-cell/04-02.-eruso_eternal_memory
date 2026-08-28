/**
 * usageLimit.js — 요금제 한도 API 에러 메시지 추출
 */
export function getUsageLimitMessage(error, fallback = "요금제 한도를 초과했습니다.") {
  const detail = error?.response?.data?.detail;
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (typeof detail === "object") {
    if (detail.message) return detail.message;
    if (detail.code === "USAGE_LIMIT_EXCEEDED") {
      return `현재 요금제 한도(${detail.limit ?? "?"}개)를 초과했습니다. 요금제를 업그레이드해 주세요.`;
    }
    if (detail.code === "POINT_CONFIRM_REQUIRED") {
      return detail.message || `추가 이용 시 ${detail.cost ?? "?"}P가 필요합니다.`;
    }
    if (detail.code === "POINTS_INSUFFICIENT") {
      return detail.message || "포인트가 부족합니다.";
    }
  }
  if (Array.isArray(detail)) {
    return detail.map((d) => d.msg || d.message || String(d)).join("\n");
  }
  return fallback;
}

export function isUsageLimitError(error) {
  const code = error?.response?.data?.detail?.code;
  const status = error?.response?.status;
  return (
    code === "USAGE_LIMIT_EXCEEDED"
    || code === "POINT_CONFIRM_REQUIRED"
    || code === "POINTS_INSUFFICIENT"
    || status === 402
    || (status === 403 && code === "USAGE_LIMIT_EXCEEDED")
  );
}
