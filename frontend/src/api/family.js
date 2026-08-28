import API from "../api";

export const listFamily = () => API.get("/app/family");
export const getFamilyQuota = () => API.get("/app/family/quota");
export const registerFamily = (data) => API.post("/app/family", data);
export const purchaseFamilySeats = (quantity = 1) =>
  API.post("/app/family/seats", { quantity });
export const removeFamily = (id) => API.delete(`/app/family/${id}`);
export const reissueFamilyInvite = (id) => API.post(`/app/family/${id}/reissue`);

export const getFamilyInvite = (code) =>
  API.get(`/app/family/invite/${encodeURIComponent(code)}`);
export const sendFamilyInviteOtp = (code) =>
  API.post(`/app/family/invite/${encodeURIComponent(code)}/send-otp`);
export const claimFamilyInvite = (code, otp) =>
  API.post(`/app/family/invite/${encodeURIComponent(code)}/claim`, {
    otp: otp || undefined,
  });
