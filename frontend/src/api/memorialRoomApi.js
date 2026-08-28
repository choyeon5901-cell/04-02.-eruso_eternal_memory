import API, { freshGet } from "./api";

// ===============================
// 기본 추모공간 CRUD
// ===============================

// 목록 조회
export const getRooms = () => {
  return API.get("/memorial-rooms");
};

// 상세 조회
export const getRoom = (id) => {
  return API.get(`/memorial-rooms/${id}`);
};

// 생성 - JSON
export const createRoom = (data) => {
  return API.post("/memorial-rooms", data);
};

// 생성 - 이미지 포함 FormData
export const createRoomWithImage = (formData) => {
  return API.post("/memorial-rooms", formData);
};

// 수정 - JSON
export const updateRoom = (id, data) => {
  return API.put(`/memorial-rooms/${id}`, data);
};

// 수정 - 이미지 포함 FormData
export const updateRoomWithImage = (id, formData) => {
  return API.put(`/memorial-rooms/${id}`, formData);
};

// 삭제
export const deleteRoom = (id, params = {}) =>
  API.delete(`/memorial-rooms/${id}`, {
    params: {
      current_user_id: params.currentUserId,
      current_user_role: params.currentUserRole || "user",
    },
  });

// ===============================
// 이미지 업로드 / 대표 이미지 등록
// ===============================

// ImageUpload.js에서 사용하는 함수
export const uploadRoomImage = (roomId, formData, authentication = {}) => {
  const authFields = {
    actor_user_id: authentication.actorUserId ?? authentication.actor_user_id,
    actor_verification_method:
      authentication.actorVerificationMethod ??
      authentication.actor_verification_method ??
      "login",
    actor_verification_code:
      authentication.actorVerificationCode ??
      authentication.actor_verification_code ??
      "",
    actor_verification_confirmed:
      authentication.actorVerificationConfirmed ??
      authentication.actor_verification_confirmed ??
      true,
  };

  Object.entries(authFields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && !formData.has(key)) {
      formData.append(key, String(value));
    }
  });

  return API.post(`/memorial-rooms/${roomId}/image`, formData);
};

// 이미지 URL을 대표 이미지로 등록
export const registerRoomImageUrl = (roomId, imageUrl, authentication = {}) => {
  return API.post(`/memorial-rooms/${roomId}/image-url`, {
    image_url: imageUrl,
    imageUrl,
    ...authentication,
  });
};

// ===============================
// 인증 기반 수정 / 방문객 메시지
// ===============================

// 사용자 인증 포함 추모공간 수정
export const updateRoomWithAuthentication = (roomId, data) => {
  return API.put(`/memorial-rooms/${roomId}/authenticated`, data);
};

// ===============================
// 배경영상
// ===============================

export const uploadBgVideo = (roomId, file, duration = null, title = null) => {
  const form = new FormData();
  form.append("video", file);
  if (duration != null && !Number.isNaN(Number(duration))) {
    form.append("duration", String(duration));
  }
  if (title) form.append("title", String(title));
  // Content-Type 을 직접 넣으면 boundary 가 빠져 FastAPI 가 video 필드를 못 받음
  return API.post(`/app/memorial/${roomId}/background-video`, form, {
    timeout: 300000,
  });
};

export const listBgVideos = (roomId) => {
  return API.get(`/app/memorial/${roomId}/background-videos`);
};

export const getBgVideoStatus = (roomId) => {
  return API.get(`/app/memorial/${roomId}/background-video/status`);
};

export const activateBgVideo = (roomId, trackId) => {
  return API.post(`/app/memorial/${roomId}/background-videos/activate`, {
    track_id: trackId,
  });
};

export const deleteBgVideoTrack = (roomId, trackId) => {
  return API.delete(`/app/memorial/${roomId}/background-videos/${trackId}`);
};

export const deleteBgVideo = (roomId) => {
  return API.delete(`/app/memorial/${roomId}/background-video`);
};

export const setBgHeroType = (roomId, bgHeroType) => {
  return API.patch(`/app/memorial/${roomId}/hero-type`, { bg_hero_type: bgHeroType });
};

// 방문객 추모 메시지 수정
export const updateVisitorMessage = (roomId, data) => {
  return API.put(`/memorial-rooms/${roomId}/visitor-message`, data);
};

// ===============================
// 변경 이력 / SMS 알림 조회
// ===============================

// 추모공간 변경 이력 조회
export const getRoomChangeLogs = (roomId) => {
  return API.get(`/memorial-rooms/${roomId}/change-logs`);
};

// 추모공간 SMS 알림 예약 내역 조회
export const getRoomSmsNotifications = (roomId) => {
  return API.get(`/memorial-rooms/${roomId}/sms-notifications`);
};

// ===============================
// 대표사진 앨범 (memorial_photos) — 웹·앱 공용 /api/app
// ===============================

export const getAlbumPhotos = (roomId) =>
  API.get(`/memorial-rooms/${roomId}/photos`);

export const uploadAlbumPhoto = (roomId, file, { confirm = false } = {}) => {
  const form = new FormData();
  form.append("file", file);
  if (confirm) form.append("confirm", "true");
  return API.post(`/app/memorial/${roomId}/photo`, form, { timeout: 120000 });
};

export const updateAlbumPhoto = (roomId, photoId, data) =>
  API.patch(`/app/memorial/${roomId}/photo/${photoId}`, data);

export const deleteAlbumPhoto = (roomId, photoId) =>
  API.delete(`/app/memorial/${roomId}/photo/${photoId}`);

/** 추모관 사진·방명록 사용량 (등록 잔여 슬롯 등) */
export const getMemorialUsage = (roomId) =>
  freshGet(`/v1/memorials/${roomId}/usage`);

// ===============================
// 봉안당 배치 (관리자 등록·관리)
// ===============================

export const getColumbariumLayout = (params = {}) =>
  API.get("/memorial-rooms/columbarium-layout", { params });

export const getColumbariumInternmentLogs = (params = {}) =>
  freshGet("/memorial-rooms/columbarium-slot/logs", { params });

export const syncColumbariumSlots = (params = {}) =>
  API.post("/memorial-rooms/columbarium-slot/sync", null, { params });

export const assignColumbariumSlot = (payload) =>
  API.post("/memorial-rooms/columbarium-slot", payload);

export const clearColumbariumSlot = (payload) =>
  API.post("/memorial-rooms/columbarium-slot/clear", payload);

export default API;
