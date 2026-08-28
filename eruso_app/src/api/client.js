/**
 * src/api/client.js
 * Axios ???? + ?? ?? ?? + 401 ??
 *
 * BASE_URL ??:
 *   FORCE_LOCAL=true  ? https://api.erum2026.co.kr   (?????, adb reverse ??)
 *   FORCE_LOCAL=false ? http://123.215.44.172:8200 (??? LTE/Wi-Fi)
 *
 * ????? ?? ?:
 *   adb -s emulator-5554 reverse tcp:8200 tcp:8200
 */
import axios from "axios";
import * as SecureStore from "expo-secure-store";

// ??? ??? ?? ? false / ????? ??? ? true ???
//   ????? ???: true
//   ??? ??:      false
// const FORCE_LOCAL = true;
const FORCE_LOCAL = true;
// ??????????????????????????????????????????????????????

const LOCAL_URL = "https://api.erum2026.co.kr";
const PUB_URL   = "http://123.215.44.172:8200";  // nginx ?? uvicorn ??

export const BASE_URL = FORCE_LOCAL ? LOCAL_URL : PUB_URL;

// Axios ????
const client = axios.create({
  baseURL: `${BASE_URL}/api`,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

// 요청 인터셉터: 토큰 첨부 + FormData 시 Content-Type 제거(boundary 자동)
client.interceptors.request.use(async (config) => {
  try {
    const token = await SecureStore.getItemAsync("access_token");
    if (token) config.headers["Authorization"] = `Bearer ${token}`;
  } catch {}
  // RN/axios 기본 application/json 이 multipart 업로드를 깨뜨림
  const isForm =
    (typeof FormData !== "undefined" && config.data instanceof FormData) ||
    (config.data && typeof config.data.append === "function" && config.data._parts);
  if (isForm && config.headers) {
    delete config.headers["Content-Type"];
    delete config.headers["content-type"];
  }
  return config;
});

// ?? ????: 401 ? refresh ??
client.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refresh = await SecureStore.getItemAsync("refresh_token");
        if (refresh) {
          const r = await axios.post(`${BASE_URL}/api/auth/refresh`, {
            refresh_token: refresh,
          });
          const newToken = r.data.access_token;
          await SecureStore.setItemAsync("access_token", newToken);
          original.headers["Authorization"] = `Bearer ${newToken}`;
          return client(original);
        }
      } catch {}
    }
    return Promise.reject(error);
  }
);

export default client;
