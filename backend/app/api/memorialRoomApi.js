import axios from "axios";

const API = axios.create({
  baseURL: "https://api.erum2026.co.kr/api",
});

// ===============================
// 추모공간 기본 CRUD
// ===============================

// 목록 조회
export const getRooms = (params = {}) => {
  return API.get("/memorial-rooms/", { params });
};

// 상세 조회
export const getRoom = (id) => {
  return API.get(`/memorial-rooms/${id}`);
};

// 생성 - x-www-form-urlencoded 방식
export const createRoom = (data = {}) => {
  const body = new URLSearchParams();

  body.append("title", data?.title ?? "");
  body.append("description", data?.description ?? "");

  if (data?.ownerUserId) {
    body.append("owner_user_id", String(data.ownerUserId));
  }

  return API.post("/memorial-rooms/", body, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });
};

// 생성 - 이미지 포함 FormData 직접 전달
export const createRoomWithImage = (formData) => {
  // 브라우저가 boundary를 자동 생성해야 함
  return API.post("/memorial-rooms/", formData);
};

// 수정 - FormData 방식
export const updateRoom = (id, data = {}) => {
  const formData = new FormData();

  if (data.title !== undefined) {
    formData.append("title", data.title);
  }

  if (data.description !== undefined) {
    formData.append("description", data.description);
  }

  if (data.template !== undefined) {
    formData.append("template", data.template);
  }

  if (data.actorUserId !== undefined) {
    formData.append("actor_user_id", String(data.actorUserId));
  }

  if (data.actor_user_id !== undefined) {
    formData.append("actor_user_id", String(data.actor_user_id));
  }

  if (data.actorPassword !== undefined) {
    formData.append("actor_password", data.actorPassword);
  }

  if (data.actor_password !== undefined) {
    formData.append("actor_password", data.actor_password);
  }

  if (data.actorVerificationMethod !== undefined) {
    formData.append("actor_verification_method", data.actorVerificationMethod);
  }

  if (data.actor_verification_method !== undefined) {
    formData.append("actor_verification_method", data.actor_verification_method);
  }

  if (data.actorVerificationCode !== undefined) {
    formData.append("actor_verification_code", data.actorVerificationCode);
  }

  if (data.actor_verification_code !== undefined) {
    formData.append("actor_verification_code", data.actor_verification_code);
  }

  if (data.actorVerificationConfirmed !== undefined) {
    formData.append("actor_verification_confirmed", String(data.actorVerificationConfirmed));
  }

  if (data.actor_verification_confirmed !== undefined) {
    formData.append("actor_verification_confirmed", String(data.actor_verification_confirmed));
  }

  if (data.image) {
    formData.append("image", data.image);
  }

  return API.put(`/memorial-rooms/${id}`, formData);
};

// 수정 - 이미지 포함 FormData
export const updateRoomWithImage = (id, formData) => {
  return API.put(`/memorial-rooms/${id}`, formData);
};

// 운영형 인증 수정 API
export const updateRoomWithAuthentication = (roomId, data = {}) => {
  return API.put(`/memorial-rooms/${roomId}/authenticated`, {
    title: data.title,
    description: data.description,
    template: data.template,
    actorUserId: data.actorUserId ?? data.actor_user_id,
    actorVerificationMethod:
      data.actorVerificationMethod ?? data.actor_verification_method ?? "login",
    actorVerificationCode:
      data.actorVerificationCode ?? data.actor_verification_code ?? "",
    actorVerificationConfirmed:
      data.actorVerificationConfirmed ?? data.actor_verification_confirmed ?? true,
  });
};

// 삭제
export const deleteRoom = (id) => {
  return API.delete(`/memorial-rooms/${id}`);
};

// ===============================
// 대표 이미지 등록
// ===============================

export const uploadRoomImage = async (roomId, fileOrFormData, authentication = {}) => {
  const formData = new FormData();

  if (fileOrFormData instanceof FormData) {
    const image = fileOrFormData.get("image");
    if (image) {
      formData.append("image", image);
    }
  } else if (fileOrFormData) {
    formData.append("image", fileOrFormData);
  }

  const actorUserId =
    authentication.actorUserId ?? authentication.actor_user_id;

  if (actorUserId !== undefined && actorUserId !== null && actorUserId !== "") {
    formData.append("actor_user_id", String(actorUserId));
  }

  formData.append(
    "actor_verification_method",
    authentication.actorVerificationMethod ??
      authentication.actor_verification_method ??
      "login"
  );

  formData.append(
    "actor_verification_code",
    authentication.actorVerificationCode ??
      authentication.actor_verification_code ??
      ""
  );

  formData.append(
    "actor_verification_confirmed",
    String(
      authentication.actorVerificationConfirmed ??
        authentication.actor_verification_confirmed ??
        true
    )
  );

  console.log("대표사진 업로드 FormData 확인", {
    roomId,
    hasImage: !!formData.get("image"),
    actorUserId: formData.get("actor_user_id"),
    method: formData.get("actor_verification_method"),
    confirmed: formData.get("actor_verification_confirmed"),
  });

  const response = await fetch(`https://api.erum2026.co.kr/api/memorial-rooms/${roomId}/image`, {
    method: "POST",
    body: formData,
  });

  const responseText = await response.text();
  let data = null;

  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
  }

  if (!response.ok) {
    const error = new Error(
      typeof data === "object" ? JSON.stringify(data) : String(data || "이미지 업로드 실패")
    );
    error.response = {
      status: response.status,
      data,
    };
    throw error;
  }

  return { data };
};

export const registerRoomImageUrl = (roomId, imageUrl, authentication = {}) => {
  return API.post(`/memorial-rooms/${roomId}/image-url`, {
    image_url: imageUrl,
    actorUserId: authentication.actorUserId ?? authentication.actor_user_id,
    actorVerificationMethod:
      authentication.actorVerificationMethod ??
      authentication.actor_verification_method ??
      "login",
    actorVerificationCode:
      authentication.actorVerificationCode ??
      authentication.actor_verification_code ??
      "",
    actorVerificationConfirmed:
      authentication.actorVerificationConfirmed ??
      authentication.actor_verification_confirmed ??
      true,

    // 백엔드 snake_case 호환용도 같이 전달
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
  });
};

// ===============================
// 방문객 메시지
// ===============================

export const updateVisitorMessage = (roomId, data = {}) => {
  const message = data.visitorMessage ?? data.visitor_message ?? "";

  return API.post(`/memorial-rooms/${roomId}/visitor-message`, {
    visitor_message: message,
    visitorMessage: message,

    actor_user_id: data.actorUserId ?? data.actor_user_id ?? null,
    actorUserId: data.actorUserId ?? data.actor_user_id ?? null,

    actor_verification_method:
      data.actorVerificationMethod ?? data.actor_verification_method ?? "login",
    actorVerificationMethod:
      data.actorVerificationMethod ?? data.actor_verification_method ?? "login",

    actor_verification_code:
      data.actorVerificationCode ?? data.actor_verification_code ?? "",
    actorVerificationCode:
      data.actorVerificationCode ?? data.actor_verification_code ?? "",

    actor_verification_confirmed:
      data.actorVerificationConfirmed ?? data.actor_verification_confirmed ?? true,
    actorVerificationConfirmed:
      data.actorVerificationConfirmed ?? data.actor_verification_confirmed ?? true,
  });
};

// ===============================
// 변경 이력 / SMS 알림 조회
// ===============================

export const getRoomChangeLogs = (roomId) => {
  return API.get(`/memorial-rooms/${roomId}/change-logs`);
};

export const getRoomSmsNotifications = (roomId) => {
  return API.get(`/memorial-rooms/${roomId}/sms-notifications`);
};

export default API;