export const HERO_DESCRIPTION_MAX_LEN = 200;
export const HERO_DESCRIPTION_OVERFLOW_MSG =
  "200자 초과하였으니 다시 재입력 하세요";

/** 200자 초과 시 알림 후 이전 값 유지(재입력 유도). */
export function applyHeroDescriptionInput(raw, prev = "") {
  if ((raw || "").length > HERO_DESCRIPTION_MAX_LEN) {
    alert(HERO_DESCRIPTION_OVERFLOW_MSG);
    return prev;
  }
  return raw;
}

/** 저장 전 검증. 초과면 알림 후 false. */
export function assertHeroDescriptionOk(text) {
  if ((text || "").trim().length > HERO_DESCRIPTION_MAX_LEN) {
    alert(HERO_DESCRIPTION_OVERFLOW_MSG);
    return false;
  }
  return true;
}
