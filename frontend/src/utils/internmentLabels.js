/** 저장된 구분코드는 그대로 두고, 화면·엑셀에만 쓰는 명칭 */

const ROOM_ACTION_LABEL = {
  intern: "신규안치",
  transfer: "동이전입실",
  other: "타이전입실",
  dispose: "퇴실",
  move: "동이전입실",
  clear: "타이전퇴실",
  change: "변경",
};

const ROOM_KIND_LABEL = {
  안치: "신규안치",
  동이전: "동이전입실",
  타이전: "타이전입실",
  폐기: "퇴실",
  이동: "동이전입실",
  해제: "타이전퇴실",
};

const SLOT_KIND_LABEL = {
  안치: "신규안치",
  동이전출발: "동이전퇴실",
  동이전도착: "동이전입실",
  타이전: "타이전 퇴실",
  폐기: "퇴실",
  해제: "타이전퇴실",
};

export function roomActionLabel(action, fallback) {
  return ROOM_ACTION_LABEL[action] || ROOM_KIND_LABEL[fallback] || fallback || "변경";
}

export function roomKindLabel(row) {
  return roomActionLabel(row?.action, row?.kind_code || row?.action_label);
}

export function slotKindLabel(code, fallback) {
  const key = code || "";
  return SLOT_KIND_LABEL[key] || fallback || key || "변경";
}
