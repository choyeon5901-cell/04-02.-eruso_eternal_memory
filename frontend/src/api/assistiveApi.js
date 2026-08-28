import API from "./api";

export const recognizeElderVoice = (data) => {
  const formData = new FormData();
  formData.append("transcript_hint", data.transcriptHint || "");
  formData.append("speech_rate", data.speechRate || "slow");
  formData.append("speaker_profile", data.speakerProfile || "auto");

  if (data.audio) {
    formData.append("audio", data.audio);
  }

  return API.post("/assistive/voice-recognition", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

export const analyzeMemorialText = (text) =>
  API.post("/assistive/nlp/analyze", { text });

/** 추모록 음성 업로드 → 남녀노소 STT 초안 */
export const postGuestbookVoice = (roomId, data = {}) => {
  const formData = new FormData();
  formData.append("audio", data.audio);
  if (data.guestName) formData.append("guest_name", data.guestName);
  if (data.relationship) formData.append("relationship", data.relationship);
  formData.append("speaker_profile", data.speakerProfile || "auto");
  formData.append("save", String(!!data.save));
  formData.append("analyze_nlp", String(data.analyzeNlp !== false));
  return API.post(`/memorial-rooms/${roomId}/guestbook/voice`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 180000,
  });
};

export const getRelatedKeywords = (seed, limit = 8) =>
  API.post("/assistive/keywords/related", { seed, limit });

/** 남녀노소 화자 프로필 + 추모 도메인 사전 메타 */
export const getSpeakerProfiles = () => API.get("/assistive/speaker-profiles");

export const searchMemorialPlaces = (params = {}) =>
  API.get("/assistive/location/search", { params });

export const guideLocation = (data) =>
  API.post("/assistive/location/guide", data);

export const generateMemorialContent = (data) =>
  API.post("/assistive/memorial-content/generate", data);

export const generateMultimediaMemorialPack = (data) => {
  const formData = new FormData();
  if (data.roomId) {
    formData.append("room_id", data.roomId);
  }
  if (data.currentUserId) {
    formData.append("current_user_id", data.currentUserId);
  }
  formData.append("current_user_role", data.currentUserRole || "user");
  formData.append("room_title", data.roomTitle || "고인");
  formData.append("memories", data.memories || "");
  formData.append("mood", data.mood || "warm");
  formData.append("share_url", data.shareUrl || "");

  (data.photos || []).forEach((photo) => {
    formData.append("photos", photo);
  });

  return API.post("/assistive/memorial-content/pack", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

export const generateRestorationModule = (data) =>
  API.post("/assistive/restoration/module", data);

export const generateFaceRestoration = (data) =>
  API.post("/assistive/restoration/face", data);

export const generateVoiceSynthesis = (data) =>
  API.post("/assistive/restoration/voice-synthesis", data);

export const generateRestorationFromAssets = (data) => {
  const formData = new FormData();
  if (data.roomId) {
    formData.append("room_id", data.roomId);
  }
  if (data.currentUserId) {
    formData.append("current_user_id", data.currentUserId);
  }
  formData.append("current_user_role", data.currentUserRole || "user");
  formData.append("generation_mode", data.generationMode || "full_body_render");
  formData.append("room_title", data.roomTitle || "고인");
  formData.append("memories", data.memories || "");
  formData.append("concept_description", data.conceptDescription || "");
  formData.append("situation_description", data.situationDescription || "");
  formData.append("avatar_script_text", data.avatarScriptText || "");
  formData.append("consent_confirmed", data.consentConfirmed ? "true" : "false");
  formData.append("voice_sample_seconds", data.voiceSampleSeconds || 0);

  (data.photos || []).forEach((photo) => {
    formData.append("photos", photo);
  });

  if (data.audio) {
    formData.append("audio", data.audio);
  }

  return API.post("/assistive/restoration/assets", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

export const getRestorationAssets = (params) =>
  API.get("/assistive/restoration/assets", { params });

export const getRestorationAsset = (id, params = {}) =>
  API.get(`/assistive/restoration/assets/${id}`, { params });

export const updateRestorationAsset = (id, data) =>
  API.put(`/assistive/restoration/assets/${id}`, data);

export const deleteRestorationAsset = (id, params = {}) =>
  API.delete(`/assistive/restoration/assets/${id}`, { params });
