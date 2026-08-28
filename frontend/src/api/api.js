import axios from "axios";
import { API_BASE_URL } from "../config";
import { getAccessToken } from "../auth";

const API = axios.create({
  baseURL: API_BASE_URL,
});

API.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  // FormData 업로드 시 boundary 자동 설정을 위해 Content-Type 제거
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    if (config.headers) {
      delete config.headers["Content-Type"];
      delete config.headers["content-type"];
    }
  }
  return config;
});

/** GET 캐시 우회 — 입금확인·이용권처럼 바로 바뀌는 조회 */
export function freshGet(url, config = {}) {
  return API.get(url, {
    ...config,
    headers: {
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
      ...(config.headers || {}),
    },
    params: { ...(config.params || {}), _ts: Date.now() },
  });
}

export default API;
