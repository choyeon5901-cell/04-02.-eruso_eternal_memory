import API from "./api";
import { getCurrentUser } from "../auth";

function actorParams() {
  const u = getCurrentUser({ allowAdminFallback: true }) || getCurrentUser();
  const id = u?.id || u?.user_id || u?.userId || null;
  return id ? { actorUserId: Number(id) } : {};
}

export const getFuneralNotice = (roomId) =>
  API.get(`/memorial-rooms/${roomId}/funeral-notice`, {
    params: actorParams(),
  });

export const getFuneralNoticePublic = (roomId, mournerId) =>
  API.get(`/memorial-rooms/${roomId}/funeral-notice/public`, {
    params: mournerId ? { mournerId } : {},
  });

export const saveFuneralNotice = (roomId, data) => {
  const actor = actorParams();
  return API.put(
    `/memorial-rooms/${roomId}/funeral-notice`,
    { ...data, ...actor },
    { params: actor }
  );
};

export const createFuneralNotice = (data) =>
  API.post("/funeral-notices", {
    ...data,
    ...actorParams(),
  });

/** 카톡·문자 부고 문구 분석 (+ 선택적 초안 저장) */
export const parseFuneralNoticeText = (payload) =>
  API.post("/funeral-notices/parse", {
    ...payload,
    ...actorParams(),
  });

export const listMyFuneralNotices = () =>
  API.get("/funeral-notices/mine", { params: actorParams() });

export const listAdminFuneralNotices = (params = {}) =>
  API.get("/funeral-notices/admin", {
    params: { ...actorParams(), ...params },
  });
