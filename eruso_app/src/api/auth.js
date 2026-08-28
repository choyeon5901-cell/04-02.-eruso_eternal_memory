/**
 * src/api/auth.js
 * 인증 API + SecureStore 토큰 관리
 */
import * as SecureStore from "expo-secure-store";
import client from "./client";

/** 토큰 저장 */
export async function saveTokens({ access_token, refresh_token }) {
  await SecureStore.setItemAsync("access_token", access_token);
  if (refresh_token) await SecureStore.setItemAsync("refresh_token", refresh_token);
}

/** 토큰 삭제 (로그아웃) */
export async function clearTokens() {
  await SecureStore.deleteItemAsync("access_token");
  await SecureStore.deleteItemAsync("refresh_token");
  await SecureStore.deleteItemAsync("user_info");
}

/** 사용자 정보 저장 */
export async function saveUser(user) {
  await SecureStore.setItemAsync("user_info", JSON.stringify(user));
}

/** 사용자 정보 조회 */
export async function getUser() {
  try {
    const s = await SecureStore.getItemAsync("user_info");
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

/** 원스텝 회원가입 + 추모관 자동 생성 */
export async function appRegister(data) {
  const res = await client.post("/app/register", data);
  await saveTokens(res.data.user);
  await saveUser(res.data.user);
  return res.data;
}

/** 로그인 — JSON { login_id, password } */
export async function appLogin(login_id, password) {
  const res = await client.post("/auth/login", { login_id, password });
  const token = {
    access_token:  res.data.user?.access_token  || res.data.access_token,
    refresh_token: res.data.user?.refresh_token || res.data.refresh_token,
  };
  await saveTokens(token);
  await saveUser({ ...res.data.user, ...token });
  return res.data;
}

/** 로그아웃 */
export async function appLogout() {
  await clearTokens();
}

/** 내 프로필 */
export async function getProfile() {
  const res = await client.get("/app/profile");
  return res.data;
}

/**
 * 소셜 로그인 — 각 프로바이더 SDK에서 얻은 토큰을 서버로 전달
 * @param {string} provider  "kakao" | "naver" | "google" | "apple"
 * @param {object} tokenPayload  { access_token?, id_token?, apple_name? }
 */
export async function socialLogin(provider, tokenPayload) {
  const res = await client.post("/auth/social", {
    provider,
    ...tokenPayload,
  });
  const token = {
    access_token:  res.data.user?.access_token  || res.data.access_token,
    refresh_token: res.data.user?.refresh_token || res.data.refresh_token,
  };
  await saveTokens(token);
  await saveUser({ ...res.data.user, ...token });
  return res.data;
}
