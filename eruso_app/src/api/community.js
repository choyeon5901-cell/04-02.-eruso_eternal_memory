/**
 * src/api/community.js
 * 커뮤니티 의견 수렴 API
 */
import client from "./client";

/** 의견 제출 */
export const submitFeedback = (data) =>
  client.post("/community/feedback", { board: "user", ...data }).then((r) => r.data);

/** 공개 의견 목록 (서버 페이징: items + total, 12건) */
export const getFeedbackList = (params = {}) =>
  client.get("/community/feedback", { params: { board: "user", limit: 12, ...params } }).then((r) => {
    const data = r.data;
    if (Array.isArray(data)) return { items: data, total: data.length };
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      total: Number(data?.total) || 0,
    };
  });

/** 공감 */
export const upvoteFeedback = (id) =>
  client.post(`/community/feedback/${id}/upvote`).then((r) => r.data);

/** 내 제출 목록 */
export const getMyFeedback = () =>
  client.get("/community/my-feedback").then((r) => r.data);
