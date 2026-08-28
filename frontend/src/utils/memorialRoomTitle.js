/**
 * 추모관 표시명 — title(추모관명) 우선
 *
 * memorial_rooms.title          = 추모관 이름 (목록·카드 정본)
 * memorial_rooms.memorial_name  = 부제(감성 문구)
 * deceased.name / deceased_name = 고인 성함
 *
 * 예) id 69 title=성지민, deceased=강동안 → "성지민"
 */

export function memorialRoomTitle(room, fallback = "추모관") {
  const title = String(room?.title || room?.room_title || "").trim();
  if (title) return title;
  const memorialName = String(room?.memorial_name || "").trim();
  if (memorialName) return memorialName;
  const deceased = String(
    room?.deceased_name || room?.deceased?.name || ""
  ).trim();
  if (deceased) return deceased;
  if (room?.id != null) return `추모관 #${room.id}`;
  return fallback;
}

export function memorialDeceasedName(room) {
  return String(
    room?.deceased_name || room?.deceased?.name || ""
  ).trim();
}
