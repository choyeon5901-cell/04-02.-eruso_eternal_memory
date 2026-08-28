/**
 * 디지털 정부 UI/UX — 접근 가능한 미디어
 * 가족 업로드 영상은 자막을 만들지 않는다.
 * 제목·설명이 있으면 대체 설명으로 보여 준다.
 */
export function mediaAltText(...candidates) {
  for (const c of candidates) {
    const t = String(c || "").trim();
    if (t) return t;
  }
  return "";
}

export default function MediaAlt({ text, className = "" }) {
  const body = mediaAltText(text);
  if (!body) return null;
  return (
    <details className={`accessible-media-alt ${className}`.trim()}>
      <summary>대체 설명</summary>
      <p>{body}</p>
    </details>
  );
}
