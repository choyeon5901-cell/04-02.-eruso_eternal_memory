/**
 * src/api/memorialAi.js
 * Phase 1 — 환각 방지형 추모 대화 (기억 안내) API
 */
import client from "./client";
import i18n from "../i18n";

function unwrapError(err) {
  const detail = err?.response?.data?.detail;
  if (detail && typeof detail === "object" && detail.error) {
    return detail.error;
  }
  if (typeof detail === "string") {
    return { code: "ERROR", message: detail };
  }
  return {
    code: "ERROR",
    message: err?.message || i18n.t("api.requestFailed"),
  };
}

export async function getAiSettings(roomId) {
  const r = await client.get(`/ai/v1/rooms/${roomId}/settings`);
  return r.data;
}

export async function patchAiSettings(roomId, body) {
  try {
    const r = await client.patch(`/ai/v1/rooms/${roomId}/settings`, body);
    return r.data;
  } catch (e) {
    throw unwrapError(e);
  }
}

export async function listFacts(roomId) {
  const r = await client.get(`/ai/v1/rooms/${roomId}/facts`);
  return r.data?.items || [];
}

export async function createFact(roomId, { label, value, weight = 1.0 }) {
  try {
    const r = await client.post(`/ai/v1/rooms/${roomId}/facts`, { label, value, weight });
    return r.data;
  } catch (e) {
    throw unwrapError(e);
  }
}

export async function rebuildIndex(roomId, sources) {
  try {
    const r = await client.post(`/ai/v1/rooms/${roomId}/index/rebuild`, {
      sources: sources || null,
    });
    return r.data;
  } catch (e) {
    throw unwrapError(e);
  }
}

export async function postGuideChat(roomId, { message, session_id = null }) {
  try {
    const r = await client.post(`/ai/v1/rooms/${roomId}/chat`, {
      message,
      session_id,
      locale: "ko-KR",
    });
    return r.data;
  } catch (e) {
    throw unwrapError(e);
  }
}

export async function listGuideSessions(roomId) {
  const r = await client.get(`/ai/v1/rooms/${roomId}/chat/sessions`);
  return r.data?.items || [];
}

export async function listGuideMessages(roomId, sessionId) {
  const r = await client.get(
    `/ai/v1/rooms/${roomId}/chat/sessions/${sessionId}/messages`
  );
  return r.data?.items || [];
}
