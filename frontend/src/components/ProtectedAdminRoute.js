/**
 * ProtectedAdminRoute.js — 중앙 인증 가드 (개선판)
 *
 * 변경 이력:
 * v3 — JWT 서버 검증, 토큰 갱신, 관리자/사용자 접근 제어 통합
 * v4 — adminOnly=관리자 세션 / 사용자 페이지=사용자 세션
 * v5 — allowAdmin: 사용자 세션 없으면 관리자 세션으로 새 창 편집 허용
 */
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getCurrentUser, isAdmin, loginUser, logoutUser } from "../auth";
import { API_BASE_URL } from "../config";

async function verifyOrRefreshToken(user, sessionContext) {
  const accessToken = user?.access_token;
  const refreshToken = user?.refresh_token;

  if (!accessToken) return { valid: false };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    let res;
    try {
      res = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (res.ok) return { valid: true };

    if (res.status === 401 && refreshToken) {
      const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (refreshRes.ok) {
        const data = await refreshRes.json();
        loginUser(
          { ...user, access_token: data.access_token },
          { context: sessionContext }
        );
        return { valid: true };
      }
    }
    return { valid: false };
  } catch {
    return { valid: true, offline: true };
  }
}

function ProtectedAdminRoute({ children, adminOnly = false, allowAdmin = false, redirectTo }) {
  const location = useLocation();
  const userSession = getCurrentUser({ context: "user" });
  const adminSession = getCurrentUser({ context: "admin" });

  let sessionContext = "user";
  let user = null;
  if (adminOnly) {
    sessionContext = "admin";
    user = adminSession;
  } else if (userSession) {
    sessionContext = "user";
    user = userSession;
  } else if (allowAdmin && adminSession) {
    sessionContext = "admin";
    user = adminSession;
  }

  const [authState, setAuthState] = useState("checking");

  // 제사당 무료체험: 비로그인도 체험 화면 진입 허용
  const isTrialPublic =
    location.pathname.startsWith("/jesa-trial")
    || (
      location.pathname === "/service-select"
      && new URLSearchParams(location.search || "").get("mode") === "trial"
    );

  useEffect(() => {
    if (!user) {
      setAuthState("fail");
      return;
    }
    if (!user.access_token && !user.refresh_token) {
      setAuthState("fail");
      return;
    }
    if (!user.access_token) {
      setAuthState("ok");
      return;
    }
    verifyOrRefreshToken(user, sessionContext).then(({ valid }) => {
      if (!valid) {
        logoutUser({ context: sessionContext });
        setAuthState("fail");
      } else {
        setAuthState("ok");
      }
    });
  }, [user, sessionContext]);

  if (authState === "checking") {
    // 비로그인 무료체험은 토큰 검증 대기 없이 바로 노출
    if (!user && isTrialPublic) return children;
    return null;
  }

  if ((authState === "fail" || !user) && isTrialPublic) {
    return children;
  }

  if (authState === "fail" || !user) {
    const loginPath = redirectTo || (adminOnly ? "/admin-login" : "/login");
    const fullFrom = `${location.pathname}${location.search || ""}`;
    const isServiceSelect =
      location.pathname === "/service-select"
      || location.pathname.startsWith("/jesa-trial");
    const trialMode =
      (location.pathname === "/service-select"
        && new URLSearchParams(location.search || "").get("mode") === "trial")
      || location.pathname.startsWith("/jesa-trial");
    const signupQuery =
      redirectTo === "/signup" && isServiceSelect
        ? (trialMode ? "?from=service-select&mode=trial" : "?from=service-select")
        : "";
    return (
      <Navigate
        to={`${loginPath}${signupQuery}`}
        replace
        state={{
          from: fullFrom,
          reason: redirectTo === "/signup" ? "signup_required" : "login_required",
        }}
      />
    );
  }

  if (adminOnly && !isAdmin(user)) {
    return <Navigate to="/admin-login" replace state={{ reason: "admin_required" }} />;
  }

  return children;
}

export default ProtectedAdminRoute;
