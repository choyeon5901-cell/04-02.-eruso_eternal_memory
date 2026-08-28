/**
 * FastAPI / 일반 API 에러 detail → 화면용 문자열
 * (422 배열 {type,loc,msg,...} 을 React child로 넣으면 런타임 크래시)
 */
export function formatApiErrorDetail(detail, fallback = "요청에 실패했습니다.") {
  if (detail == null || detail === "") return fallback;
  if (typeof detail === "string") {
    const trimmed = detail.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return formatApiErrorDetail(JSON.parse(trimmed), trimmed);
      } catch {
        /* plain text */
      }
    }
    return trimmed;
  }
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => formatApiErrorDetail(item, ""))
      .filter(Boolean);
    return parts.join(" ") || fallback;
  }
  if (typeof detail === "object") {
    if (typeof detail.message === "string" && detail.message.trim()) {
      return detail.message.trim();
    }
    if (detail.detail !== undefined) {
      return formatApiErrorDetail(detail.detail, fallback);
    }
    if (typeof detail.msg === "string" && detail.msg.trim()) {
      return detail.msg.trim();
    }
    try {
      return JSON.stringify(detail);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function apiErrorMessage(err, fallback = "요청에 실패했습니다.") {
  return formatApiErrorDetail(err?.response?.data?.detail ?? err?.message, fallback);
}
