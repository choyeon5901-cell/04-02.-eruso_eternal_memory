/**
 * 추모관 역할 표기 — 가족 / 주인장
 * 예: "성지민 추모관의 가족", "소지우 추모관의 주인장"
 * 표시명은 title(추모관명) 우선 — memorialRoomTitle 참고
 */
import { memorialRoomTitle } from "./memorialRoomTitle";

export function memorialPersonName(room) {
  return memorialRoomTitle(room, "");
}

export function familyRoleLabel(roomOrName) {
  const name =
    typeof roomOrName === "string" ? roomOrName.trim() : memorialPersonName(roomOrName);
  return name ? `${name} 추모관의 가족` : "추모관의 가족";
}

export function ownerRoleLabel(roomOrName) {
  const name =
    typeof roomOrName === "string" ? roomOrName.trim() : memorialPersonName(roomOrName);
  return name ? `${name} 추모관의 주인장` : "추모관의 주인장";
}
