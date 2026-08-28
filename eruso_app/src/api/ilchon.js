/**
 * src/api/ilchon.js — 일촌(1촌)
 */
import client from "./client";

export const listOwnerIlchon = (roomId) =>
  client.get("/app/ilchon", { params: roomId ? { room_id: roomId } : {} }).then((r) => r.data);

export const listMyIlchon = () =>
  client.get("/app/ilchon/mine").then((r) => r.data);

export const getIlchonInvite = (code) =>
  client.get(`/app/ilchon/invite/${encodeURIComponent(code)}`).then((r) => r.data);

export const registerIlchon = (body) =>
  client.post("/app/ilchon", body).then((r) => r.data);

export const claimIlchon = (inviteCode) =>
  client.post("/app/ilchon/claim", { invite_code: inviteCode }).then((r) => r.data);

export const approveIlchon = (id) =>
  client.post(`/app/ilchon/${id}/approve`).then((r) => r.data);

export const rejectIlchon = (id) =>
  client.post(`/app/ilchon/${id}/reject`).then((r) => r.data);

export const revokeIlchon = (id) =>
  client.post(`/app/ilchon/${id}/revoke`).then((r) => r.data);

export const patchIlchonNotify = (id, body) =>
  client.patch(`/app/ilchon/${id}/notify`, body).then((r) => r.data);
