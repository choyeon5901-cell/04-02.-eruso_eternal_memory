/**
 * 앱 홈(탭) 프레젠테이션 — Round 2 D/E/F
 * 추모관 상세 home_layout(영정/부고…)과 별개.
 * UX: 홈 = 입장 화면 → Enter → MemorialDetail
 */
export const DEFAULT_HOME_PRESENTATION = "monument";

export const HOME_PRESENTATIONS = [
  {
    id: "monument",
    nameKey: "homePresentation.monument.name",
    descKey: "homePresentation.monument.desc",
    available: true,
    isDefault: true,
  },
  {
    id: "gallery",
    nameKey: "homePresentation.gallery.name",
    descKey: "homePresentation.gallery.desc",
    available: true,
  },
  {
    id: "cathedral",
    nameKey: "homePresentation.cathedral.name",
    descKey: "homePresentation.cathedral.desc",
    available: true,
  },
];

export const ALLOWED_HOME_PRESENTATION_IDS = HOME_PRESENTATIONS
  .filter((p) => p.available !== false)
  .map((p) => p.id);

export function resolveHomePresentation(id) {
  const hit = HOME_PRESENTATIONS.find((p) => p.id === id && p.available !== false);
  if (hit) return hit;
  return HOME_PRESENTATIONS.find((p) => p.isDefault) || HOME_PRESENTATIONS[0];
}

export default HOME_PRESENTATIONS;
