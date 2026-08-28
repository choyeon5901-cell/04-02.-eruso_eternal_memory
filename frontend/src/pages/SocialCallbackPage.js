/**
 * SocialCallbackPage.js
 * 카카오/네이버 OAuth 콜백 처리 페이지
 * 경로: /auth/kakao/callback  /auth/naver/callback
 *
 * 흐름: 카카오/네이버가 code를 들고 이 페이지로 리다이렉트
 *   → 백엔드 POST /api/auth/social (code 전달)
 *   → JWT 발급 → loginUserWithToken → /mypage or /home 이동
 */
import React, { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { loginUserWithToken, normalizeAuthUser } from "../auth";
import { API_BASE_URL } from "../config";

const API = API_BASE_URL;
const KAKAO_KEY = process.env.REACT_APP_KAKAO_REST_API_KEY || "";
const NAVER_ID  = process.env.REACT_APP_NAVER_CLIENT_ID || "";

async function exchangeCode(provider, code, redirectUri, state) {
  const body = { provider, code, redirect_uri: redirectUri };
  if (state) body.state = state;
  const r = await fetch(`${API}/auth/social`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail || `소셜 로그인 실패 (${r.status})`);
  }
  return r.json();
}

function getUserLandingPath(user, rooms, defaultRoomId) {
  // 소셜 로그인은 사용자 세션 — 관리자여도 /admin 으로 보내지 않음
  const list = Array.isArray(rooms) ? rooms : [];
  const targetId = defaultRoomId || user?.default_room_id || (list.length > 0 ? list[0]?.id : null);
  return targetId ? `/memorial/${targetId}` : "/mypage";
}

export default function SocialCallbackPage() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const params   = new URLSearchParams(location.search);
    const code     = params.get("code");
    const state    = params.get("state");
    const errorMsg = params.get("error_description") || params.get("error");

    // 경로에서 provider 추출: /auth/kakao/callback → "kakao"
    const provider = location.pathname.split("/")[2] || "kakao";

    if (errorMsg) {
      navigate(`/login?social_error=${encodeURIComponent(errorMsg)}`, { replace: true });
      return;
    }
    if (!code) {
      navigate("/login", { replace: true });
      return;
    }

    const origin      = window.location.origin;
    const redirectUri = `${origin}/auth/${provider}/callback`;

    exchangeCode(provider, code, redirectUri, state)
      .then(async (data) => {
        const user     = normalizeAuthUser(data.user || {});
        const access   = data.access_token  || data.user?.access_token;
        const refresh  = data.refresh_token || data.user?.refresh_token;
        loginUserWithToken(user, access, refresh, { context: "user" });

        const path = getUserLandingPath(user, data.rooms || [], data.default_room_id);
        navigate(path, { replace: true });
      })
      .catch((e) => {
        const msg = e.message || "";
        if (msg.includes("NOT_REGISTERED") || msg.includes("회원가입 후")) {
          navigate("/signup?from=social", { replace: true });
          return;
        }
        navigate(`/login?social_error=${encodeURIComponent(msg)}`, { replace: true });
      });
  }, [location, navigate]);

  return (
    <div style={{
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      minHeight: "100vh",
      background: "#0E1832", color: "#FAF8F5",
      fontFamily: "system-ui, sans-serif",
      gap: 16,
    }}>
      {/* 스피너 */}
      <div style={{
        width: 44, height: 44, borderRadius: "50%",
        border: "3px solid rgba(199,166,91,0.25)",
        borderTop: "3px solid #C7A65B",
        animation: "spin 0.9s linear infinite",
      }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <p style={{ fontSize: 15, color: "#C7A65B", margin: 0 }}>로그인 처리 중...</p>
      <p style={{ fontSize: 13, color: "rgba(250,248,245,0.45)", margin: 0 }}>잠시만 기다려 주세요.</p>
    </div>
  );
}
