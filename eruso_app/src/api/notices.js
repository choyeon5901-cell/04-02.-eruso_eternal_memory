/**
 * src/api/notices.js — 기일·서비스 공지 알림
 */
import client from "./client";

export const listMyNotices = (limit = 50) =>
  client.get("/app/notices", { params: { limit } }).then((r) => r.data);

export const markNoticeRead = (noticeId) =>
  client.post(`/app/notices/${noticeId}/read`).then((r) => r.data);
