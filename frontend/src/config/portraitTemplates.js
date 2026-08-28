/**
 * 고인 포트레이트 스타일 프리셋 — 은은·메모리틱·조화 중심
 */
export const PORTRAIT_TEMPLATES = [
  {
    id: "warm-memory",
    name: "따뜻한 기억",
    subname: "WARM MEMORY",
    description: "옅은 세피아와 부드러운 빛 — 사진첩에서 꺼낸 듯한 온기",
    tags: ["온기", "기억", "세피아"],
    isDefault: true,
  },
  {
    id: "soft-ivory",
    name: "소프트 아이보리",
    subname: "SOFT IVORY",
    description: "아이보리 여백과 은은한 가장자리 — 조용한 조화",
    tags: ["여백", "담백", "조화"],
  },
  {
    id: "quiet-dusk",
    name: "고요한 저녁",
    subname: "QUIET DUSK",
    description: "저녁 빛의 낮은 대비 — 차분하고 메모리틱한 톤",
    tags: ["저녁", "차분", "추억"],
  },
  {
    id: "morning-mist",
    name: "아침 안개",
    subname: "MORNING MIST",
    description: "옅은 청회색 안개, 격조 있는 여백",
    tags: ["정적", "고요함"],
  },
  {
    id: "misty-veil",
    name: "안개 베일",
    subname: "MISTY VEIL",
    description: "청회색 안개 속에서 인물이 은은하게 드러나는 무드",
    tags: ["몽환", "부드러움"],
  },
  {
    id: "ink-wash",
    name: "수묵 번짐",
    subname: "INK WASH",
    description: "담묵으로 번진 듯한 한국적 정서",
    tags: ["수묵", "한국적"],
  },
];

export const DEFAULT_PORTRAIT_TEMPLATE_ID =
  PORTRAIT_TEMPLATES.find((t) => t.isDefault)?.id ?? PORTRAIT_TEMPLATES[0].id;

export function getPortraitTemplate(id) {
  return (
    PORTRAIT_TEMPLATES.find((t) => t.id === id) ??
    PORTRAIT_TEMPLATES.find((t) => t.id === DEFAULT_PORTRAIT_TEMPLATE_ID)
  );
}
