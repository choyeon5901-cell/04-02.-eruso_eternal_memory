import API from "./api";

export const listOwnerIlchon = (roomId) =>
  API.get("/app/ilchon", { params: roomId ? { room_id: roomId } : {} });

export const listMyIlchon = () =>
  API.get("/app/ilchon/mine");

export const getIlchonInvite = (code) =>
  API.get(`/app/ilchon/invite/${encodeURIComponent(code)}`);

export const registerIlchon = (body) =>
  API.post("/app/ilchon", body);

export const claimIlchon = (inviteCode) =>
  API.post("/app/ilchon/claim", { invite_code: inviteCode });

export const approveIlchon = (id) =>
  API.post(`/app/ilchon/${id}/approve`);

export const rejectIlchon = (id) =>
  API.post(`/app/ilchon/${id}/reject`);

export const revokeIlchon = (id) =>
  API.post(`/app/ilchon/${id}/revoke`);

export const patchIlchonNotify = (id, body) =>
  API.patch(`/app/ilchon/${id}/notify`, body);

export const notifyIlchonJesa = (roomId, opts = {}) =>
  API.post("/app/ilchon/jesa-notify", {
    ...(roomId ? { room_id: Number(roomId) } : {}),
    ...(opts.jesaRoomCode ? { jesa_room_code: String(opts.jesaRoomCode).trim().toUpperCase() } : {}),
    ...(opts.jesaServiceType ? { jesa_service_type: opts.jesaServiceType } : {}),
  });
