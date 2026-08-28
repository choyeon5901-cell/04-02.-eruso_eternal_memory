/** 전역 이용신청·상담내역 모달 — UserSiteHeader 어디서든 동일하게 열기 */
const listeners = new Set();

export function subscribeUserSiteModals(handler) {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

export function openUserConsultModal() {
  listeners.forEach((fn) => fn({ type: "consult" }));
}

export function openUserConsultHistoryModal(phone = "") {
  listeners.forEach((fn) => fn({ type: "history", phone }));
}
