/**
 * 추모관 상세 홈 레이아웃 카탈로그
 *
 * edition:
 *  - monument : D/E/F (기본 제품)
 *  - funeral  : 영정/부고/빈소/한식 (별도 버전)
 *
 * ACTIVE_PRODUCT_EDITION 에 해당하는 항목만 선택 UI에 노출.
 */
import { PRODUCT_EDITIONS, ACTIVE_PRODUCT_EDITION } from "../config/productEdition";

export const DEFAULT_HOME_LAYOUT_BY_EDITION = {
  [PRODUCT_EDITIONS.MONUMENT]: "monument",
  [PRODUCT_EDITIONS.FUNERAL]: "yeongjeong",
};

export const DEFAULT_HOME_LAYOUT =
  DEFAULT_HOME_LAYOUT_BY_EDITION[ACTIVE_PRODUCT_EDITION] || "monument";

export const HOME_LAYOUTS = [
  // ── Monument edition (D/E/F) ────────────────────────────────
  {
    id: "monument",
    edition: PRODUCT_EDITIONS.MONUMENT,
    nameKey: "homeLayout.monument.name",
    descKey: "homeLayout.monument.desc",
    available: true,
    isDefault: true,
  },
  {
    id: "gallery",
    edition: PRODUCT_EDITIONS.MONUMENT,
    nameKey: "homeLayout.gallery.name",
    descKey: "homeLayout.gallery.desc",
    available: true,
  },
  {
    id: "cathedral",
    edition: PRODUCT_EDITIONS.MONUMENT,
    nameKey: "homeLayout.cathedral.name",
    descKey: "homeLayout.cathedral.desc",
    available: true,
  },

  // ── Funeral edition (별도 버전) ─────────────────────────────
  {
    id: "yeongjeong",
    edition: PRODUCT_EDITIONS.FUNERAL,
    nameKey: "homeLayout.yeongjeong.name",
    descKey: "homeLayout.yeongjeong.desc",
    available: true,
    isDefault: true,
  },
  {
    id: "bugo",
    edition: PRODUCT_EDITIONS.FUNERAL,
    nameKey: "homeLayout.bugo.name",
    descKey: "homeLayout.bugo.desc",
    available: true,
  },
  {
    id: "binso",
    edition: PRODUCT_EDITIONS.FUNERAL,
    nameKey: "homeLayout.binso.name",
    descKey: "homeLayout.binso.desc",
    available: true,
  },
  {
    id: "hansik",
    edition: PRODUCT_EDITIONS.FUNERAL,
    nameKey: "homeLayout.hansik.name",
    descKey: "homeLayout.hansik.desc",
    available: true,
  },
  {
    id: "christian",
    edition: PRODUCT_EDITIONS.FUNERAL,
    nameKey: "homeLayout.christian.name",
    descKey: "homeLayout.christian.desc",
    available: false,
  },
  {
    id: "lotus",
    edition: PRODUCT_EDITIONS.FUNERAL,
    nameKey: "homeLayout.lotus.name",
    descKey: "homeLayout.lotus.desc",
    available: false,
  },
];

function inActiveEdition(l) {
  return l.edition === ACTIVE_PRODUCT_EDITION;
}

/** 현재 에디션에서 선택 가능한 id */
export const ALLOWED_HOME_LAYOUT_IDS = HOME_LAYOUTS
  .filter((l) => inActiveEdition(l) && l.available !== false)
  .map((l) => l.id);

/** 서버 저장용 — 두 에디션 id 모두 허용 (교차 배포 호환) */
export const ALL_HOME_LAYOUT_IDS = HOME_LAYOUTS
  .filter((l) => l.available !== false)
  .map((l) => l.id);

export function resolveHomeLayout(id) {
  const pool = HOME_LAYOUTS.filter(inActiveEdition);
  const hit = pool.find((l) => l.id === id && l.available !== false);
  if (hit) return hit;
  // 다른 에디션 id가 저장돼 있으면 현재 에디션 기본으로 폴백
  return pool.find((l) => l.isDefault) || pool[0] || HOME_LAYOUTS[0];
}

export function listSelectableHomeLayouts() {
  return HOME_LAYOUTS.filter((l) => inActiveEdition(l) && l.available !== false);
}

export function listUpcomingHomeLayouts() {
  return HOME_LAYOUTS.filter((l) => inActiveEdition(l) && l.available === false);
}

export default HOME_LAYOUTS;
