/**
 * 제품 에디션 — 한 앱에 두 문법을 섞지 않음
 *
 *  monument : D/E/F 시네마틱 (기본 제품)
 *  funeral  : 영정·부고·빈소·한식 (별도 버전)
 *
 * 전환은 빌드/설정 단위. 런타임에 섞어 쓰지 않음.
 */
export const PRODUCT_EDITIONS = {
  MONUMENT: "monument",
  FUNERAL: "funeral",
};

/** 현재 출시 에디션 — 모뉴먼트 기본 */
export const ACTIVE_PRODUCT_EDITION = PRODUCT_EDITIONS.MONUMENT;

export function isMonumentEdition() {
  return ACTIVE_PRODUCT_EDITION === PRODUCT_EDITIONS.MONUMENT;
}

export function isFuneralEdition() {
  return ACTIVE_PRODUCT_EDITION === PRODUCT_EDITIONS.FUNERAL;
}

export default ACTIVE_PRODUCT_EDITION;
