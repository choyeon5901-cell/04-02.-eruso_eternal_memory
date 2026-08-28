/**
 * src/api/memorial.js
 * 추모관 API
 */
import client from "./client";

/** 내 추모관 목록 */
export const getMyMemorials = () =>
  client.get("/app/my-memorial").then((r) => r.data);

/** 추모관 생성 */
export const createMemorial = (data) =>
  client.post("/app/memorial/create", data).then((r) => r.data);

/** 추모관 수정 */
export const updateMemorial = (id, data) =>
  client.put(`/app/memorial/${id}`, data).then((r) => r.data);

/** 공개/비공개 전환 */
export const setMemorialPublic = (id, isPublic) =>
  client.patch(`/app/memorial/${id}/public`, { is_public: isPublic }).then((r) => r.data);

/** 추모관 사진 목록 — photo_url 필드로 정규화 */
export const getMemorialPhotos = (roomId) =>
  client.get(`/app/memorial/${roomId}/photos`)
    .then((r) => {
      const list = Array.isArray(r.data) ? r.data : [];
      // 서버가 url / image_url / photo_url 중 어떤 필드로 오든 photo_url로 통일
      return list.map((p) => ({
        ...p,
        photo_url: p.photo_url || p.url || p.image_url || null,
        restored_url: p.restored_url || null,
        restore_mode: p.restore_mode || null,
      }));
    })
    .catch(() => []);

/** 사진 업로드 — MIME 타입 정규화 */
export async function uploadPhoto(roomId, uri, { confirm = false } = {}) {
  const filename = uri.split("/").pop() || "photo.jpg";
  const rawExt   = (filename.split(".").pop() || "jpg").toLowerCase();

  // MIME 타입 매핑 — 서버 허용 목록과 일치
  const MIME_MAP = {
    jpg: "image/jpeg", jpeg: "image/jpeg",
    png: "image/png",  gif: "image/gif",
    webp: "image/webp",
    heic: "image/heic", heif: "image/heif",
    bmp: "image/bmp",   tiff: "image/tiff",
  };
  const type = MIME_MAP[rawExt] || "image/jpeg";
  // 서버에 보낼 파일명은 확장자 그대로 (서버에서 변환)
  const safeName = filename.replace(/[^\w.\-]/g, "_");

  const form = new FormData();
  form.append("file", { uri, name: safeName, type });
  if (confirm) form.append("confirm", "true");

  const res = await client.post(`/app/memorial/${roomId}/photo`, form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 30000,  // 대용량 파일 대비
  });
  return res.data;
}

/**
 * 요금제 한도 초과 시 포인트 등록(confirm) 재시도.
 * 포인트로 등록된 사진은 서버에서 한도 집계 제외.
 */
export async function uploadPhotoWithPointConfirm(roomId, uri, askConfirm) {
  try {
    return await uploadPhoto(roomId, uri, { confirm: false });
  } catch (e) {
    const detail = e?.response?.data?.detail;
    const need =
      e?.response?.status === 402
      || detail?.code === "POINT_CONFIRM_REQUIRED";
    if (!need) throw e;
    const cost = detail?.cost ?? 50;
    const bal = detail?.balance;
    const message =
      detail?.message
      || `요금제 사진 한도를 초과했습니다. ${cost}P로 등록하면 한도에 포함되지 않습니다.`
        + (bal != null ? ` (잔액 ${bal}P)` : "");
    const ok = askConfirm
      ? await askConfirm(message, cost, bal)
      : false;
    if (!ok) {
      const cancel = new Error("POINT_CONFIRM_CANCELLED");
      cancel.code = "POINT_CONFIRM_CANCELLED";
      throw cancel;
    }
    return uploadPhoto(roomId, uri, { confirm: true });
  }
}

/** 사진 삭제 */
export const deletePhoto = (roomId, photoId) =>
  client.delete(`/app/memorial/${roomId}/photo/${photoId}`).then((r) => r.data);

/** 방명록 조회 (비로그인 가능) */
export const getGuestbook = (roomId) =>
  client.get(`/memorial-rooms/${roomId}/guestbook`).then((r) => r.data);

/** 방명록 작성 — 로그인 사용자 */
export const postGuestbook = (roomId, data) =>
  client.post(`/memorial-rooms/${roomId}/guestbook`, data).then((r) => r.data);

/** 추모록 음성 업로드 → 남녀노소 STT 초안 (save=true면 바로 등록) */
export const postGuestbookVoice = (roomId, { audio, guestName, relationship, speakerProfile = "auto", save = false }) => {
  const form = new FormData();
  form.append("audio", audio);
  if (guestName) form.append("guest_name", guestName);
  if (relationship) form.append("relationship", relationship);
  form.append("speaker_profile", speakerProfile);
  form.append("save", String(!!save));
  return client
    .post(`/memorial-rooms/${roomId}/guestbook/voice`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 180000,
    })
    .then((r) => r.data);
};

/** 방명록 작성 — 비로그인 게스트 (토큰 없이 직접 axios) */
export const postGuestbookGuest = async (roomId, data) => {
  const axios = (await import("axios")).default;
  const { BASE_URL } = await import("./client");
  const res = await axios.post(
    `${BASE_URL}/api/memorial-rooms/${roomId}/guestbook`,
    data,
    { headers: { "Content-Type": "application/json" }, timeout: 10000 }
  );
  return res.data;
};

/** 고인 대표 사진 업로드 (추모관 상단 인물 사진) */
export const uploadPortrait = async (roomId, uri) => {
  const ext  = uri.split('.').pop().toLowerCase() || 'jpg';
  const MIME = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', heic:'image/jpeg' };
  const mime = MIME[ext] || 'image/jpeg';
  // heic는 서버가 거부 — 업로드 전 차단
  if (ext === 'heic') throw Object.assign(new Error('HEIC'), { _type: 'heic' });
  const form = new FormData();
  form.append('file', { uri: uri, name: 'portrait_' + roomId + '.' + ext, type: mime });
  return client.post('/app/memorial/' + roomId + '/portrait', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  }).then(r => r.data);
};

export const uploadBackground = async (roomId, uri) => {
  const ext  = uri.split('.').pop().toLowerCase() || 'jpg';
  const MIME = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', heic:'image/heic' };
  const mime = MIME[ext] || 'image/jpeg';
  const form = new FormData();
  form.append('file', { uri: uri, name: 'bg_' + roomId + '.' + ext, type: mime });
  return client.post('/app/memorial/' + roomId + '/background', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  }).then(function(r){ return r.data; });
};

/** 웹 공유 링크 반환 */
export const getShareUrl = (roomId) => {
  const { BASE_URL } = require('./client');
  return BASE_URL + '/api/app/memorial/' + roomId + '/share';
};

/** 사진 업로드 */
export const uploadMemorialPhoto = (roomId, uri) => {
  const form = new FormData();
  const filename = uri.split("/").pop();
  const ext = filename.split(".").pop().toLowerCase();
  const mimeMap = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
  form.append("file", { uri, name: filename, type: mimeMap[ext] || "image/jpeg" });
  return client.post(`/app/memorial/${roomId}/photo`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  }).then((r) => r.data);
};

/** 사진 삭제 */
export const deleteMemorialPhoto = (roomId, photoId) =>
  client.delete(`/app/memorial/${roomId}/photo/${photoId}`).then((r) => r.data);

/** 공개 추모관 목록 (비로그인 가능) */
/** 추모관 통계: todayVisits / totalVisits / messageCount */
export const getRoomStats = (roomId) =>
  client.get(`/admin/stats/room/${roomId}/stats`).then((r) => r.data).catch(() => ({
    todayVisits: 0, totalVisits: 0, messageCount: 0,
  }));

export const getPublicMemorials = (page = 1, limit = 20) =>
  client.get("/app/public-memorials", { params: { page, limit } }).then((r) =>
    Array.isArray(r.data) ? r.data : []
  ).catch(() => []);

/** 공개 추모관 상세 (비로그인 가능) */
export const getPublicMemorial = (roomId) =>
  client.get(`/app/memorial/${roomId}/public`).then((r) => r.data);

/** AI 영상 자산 목록 */
export const getAiVideos = (roomId) =>
  client.get(`/assistive/avatar-video/${roomId}`).then((r) =>
    Array.isArray(r.data) ? r.data : []
  ).catch(() => []);

// ══════════════════════════════════════════════════════════
// 배경영상 API
// ══════════════════════════════════════════════════════════

/** 배경영상 업로드 (multipart/form-data) */
export const uploadBgVideo = async (roomId, uri, duration) => {
  const formData = new FormData();
  const ext = (uri.split(".").pop() || "mp4").toLowerCase();
  const mime = ext === "mov" ? "video/quicktime" : `video/${ext}`;
  formData.append("video", { uri, name: `bg_video_${Date.now()}.${ext}`, type: mime });
  if (duration) formData.append("duration", String(duration));
  // Content-Type 수동 지정 금지 — boundary 누락으로 서버가 video 필드를 못 받음
  const res = await client.post(`/app/memorial/${roomId}/background-video`, formData, {
    timeout: 120000,
  });
  return res.data;
};

/** 배경영상 처리 상태 조회 */
export const getBgVideoStatus = (roomId) =>
  client.get(`/app/memorial/${roomId}/background-video/status`).then((r) => r.data);

/** 배경영상 삭제 */
export const deleteBgVideo = (roomId) =>
  client.delete(`/app/memorial/${roomId}/background-video`).then((r) => r.data);

/** 사진 설명 수정 */
export const updatePhotoCaption = (roomId, photoId, caption) =>
  client.patch(`/app/memorial/${roomId}/photo/${photoId}`, { caption }).then((r) => r.data);
