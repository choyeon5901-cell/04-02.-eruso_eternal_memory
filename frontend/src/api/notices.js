import API from "./api";

export const listMyNotices = (limit = 50) =>
  API.get("/app/notices", { params: { limit } });

export const markNoticeRead = (noticeId) =>
  API.post(`/app/notices/${noticeId}/read`);

export const markAllNoticesRead = () =>
  API.post("/app/notices/read-all");

export const markNoticesReadBatch = (noticeIds) =>
  API.post("/app/notices/read-batch", { notice_ids: noticeIds });
