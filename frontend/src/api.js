import axios from "axios";
import { API_BASE_URL } from "./config";
import { getAccessToken, logoutUser, getAuthContext } from "./auth";

const API = axios.create({
  baseURL: API_BASE_URL,
});

// ── 요청 인터셉터: 모든 요청에 JWT 자동 첨부 ─────────────────────
API.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers["Content-Type"];
        delete config.headers["content-type"];
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ── 응답 인터셉터: 401(인증 만료)만 자동 로그아웃 ───────────────
// 403은 권한/요금제 거절이므로 세션을 끊지 않는다.
API.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    const isBrowser = typeof window !== "undefined";

    if (status === 401 && isBrowser && !error.config?.skipAuthRedirect) {
      const path = window.location.pathname;
      if (!path.includes("login") && !path.includes("signup")) {
        const ctx = getAuthContext(path);
        logoutUser({ context: ctx });
        window.location.href = ctx === "admin" ? "/admin-login" : "/login";
      }
    }
    return Promise.reject(error);
  }
);

// 하위 호환 export
export const loginWithPassword = (data) => {
  return API.post("/auth/login", data);
};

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
