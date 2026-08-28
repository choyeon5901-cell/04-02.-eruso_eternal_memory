/**
 * auth.js — 인증 유틸리티
 *
 * 세션 분리:
 * 1. localStorage 키 분리: 관리자=eruso_auth_admin / 일반=eruso_auth_user
 * 2. 경로 컨텍스트로 읽기/쓰기
 *    - /admin*, /admin-login, /consultations → admin 세션만
 *    - 그 외(사용자 페이지·/login) → user 세션만
 *    → 한쪽만 로그인해도 다른 영역이 따라가지 않음
 * 3. JWT audience(aud) 클레임 저장
 * 4. storage 이벤트: 같은 컨텍스트 탭만 동기화
 */

/** 역할별 스토리지 키 */
const ADMIN_KEY = "eruso_auth_admin";
const USER_KEY = "eruso_auth_user";
const DEFAULT_MEMORIAL_ROOM_KEY = "eruso_default_memorial_room_id";

/**
 * URL 기준으로 세션 컨텍스트 결정.
 * 로그인 화면(/login vs /admin-login)과 보호 라우트가 서로 다른 키를 쓰게 한다.
 */
export function getAuthContext(pathname) {
  const path =
    pathname ||
    (typeof window !== "undefined" ? window.location.pathname : "/") ||
    "/";

  if (
    path.startsWith("/admin-login") ||
    path.startsWith("/admin") ||
    path.startsWith("/consultations")
  ) {
    return "admin";
  }
  return "user";
}

function _keyForContext(context) {
  return context === "admin" ? ADMIN_KEY : USER_KEY;
}

function _readStoredUser(key) {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return normalizeAuthUser(JSON.parse(raw));
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}

// ── normalizeAuthUser ────────────────────────────────────────────

export function normalizeAuthUser(userPayload = {}) {
  const loginId =
    userPayload.login_id ||
    userPayload.loginId ||
    userPayload.username ||
    userPayload.name ||
    "";

  const name =
    userPayload.name ||
    userPayload.username ||
    userPayload.login_id ||
    userPayload.loginId ||
    userPayload.email?.split("@")[0] ||
    "user";

  const role = userPayload.role || userPayload.user_role || "user";

  return {
    ...userPayload,

    id: userPayload.id ?? userPayload.user_id ?? userPayload.userId ?? "",
    user_id: userPayload.user_id ?? userPayload.id ?? userPayload.userId ?? "",
    userId: userPayload.userId ?? userPayload.id ?? userPayload.user_id ?? "",

    login_id: userPayload.login_id ?? loginId,
    loginId,
    username: userPayload.username ?? name,
    name,

    email: userPayload.email ?? "",
    role,

    user_type: userPayload.user_type ?? userPayload.userType ?? "",
    userType: userPayload.userType ?? userPayload.user_type ?? "",

    verification_level:
      userPayload.verification_level ?? userPayload.verificationLevel ?? "",
    verificationLevel:
      userPayload.verificationLevel ?? userPayload.verification_level ?? "",

    provider: userPayload.provider ?? "",
    is_family_member:
      userPayload.is_family_member === true ||
      userPayload.isFamilyMember === true ||
      String(userPayload.provider || "").trim().toLowerCase() === "family_invite",
    isFamilyMember:
      userPayload.isFamilyMember === true ||
      userPayload.is_family_member === true ||
      String(userPayload.provider || "").trim().toLowerCase() === "family_invite",
    account_kind:
      userPayload.account_kind ||
      userPayload.accountKind ||
      (String(userPayload.provider || "").trim().toLowerCase() === "family_invite"
        ? "family_member"
        : "owner"),
    accountKind:
      userPayload.accountKind ||
      userPayload.account_kind ||
      (String(userPayload.provider || "").trim().toLowerCase() === "family_invite"
        ? "family_member"
        : "owner"),

    loggedInAt: userPayload.loggedInAt || new Date().toISOString(),
  };
}

// ── 읽기 / 쓰기 헬퍼 ────────────────────────────────────────────

/**
 * 현재 경로(또는 options.context)에 맞는 세션만 반환.
 * 관리자 로그인만 있는 상태에서 /login 이 관리자로 잡히지 않도록
 * 로그인·가입 화면에서는 폴백하지 않는다.
 *
 * @param {{ context?: 'admin'|'user', allowAdminFallback?: boolean }} [options]
 */
export function getCurrentUser(options = {}) {
  const context = options.context ?? getAuthContext();
  const primary = _readStoredUser(_keyForContext(context));
  if (primary) return primary;

  // 유지 창 유지관리: 사용자 영역에서 사용자 세션이 없으면 관리자 세션 사용
  const allowFallback =
    options.allowAdminFallback !== undefined
      ? options.allowAdminFallback
      : context === "user";

  if (allowFallback && typeof window !== "undefined") {
    const path = window.location.pathname || "";
    if (
      !path.includes("login") &&
      !path.includes("signup") &&
      !path.includes("find-account")
    ) {
      const admin = _readStoredUser(ADMIN_KEY);
      if (admin && isAdmin(admin)) return admin;
    }
  }
  return null;
}

/** 디버그/특수 용도: 어느 쪽이든 있는 세션 (경로 무시) */
export function getAnyLoggedInUser() {
  return _readStoredUser(ADMIN_KEY) || _readStoredUser(USER_KEY);
}

/**
 * 로그인 저장 — 현재 화면 컨텍스트(또는 options.context) 키에만 기록.
 * /login 으로 들어온 관리자도 user 키에 저장되어 사용자 페이지만 사용.
 */
export function loginUser(userPayload, options = {}) {
  const user = normalizeAuthUser(userPayload);
  const context = options.context ?? getAuthContext();
  const key = _keyForContext(context);
  const stored = { ...user, session_scope: context };
  localStorage.setItem(key, JSON.stringify(stored));
  return normalizeAuthUser(stored);
}

export function saveCurrentUser(userPayload, options = {}) {
  return loginUser(userPayload, options);
}

/**
 * 로그아웃: 현재 컨텍스트 세션만 제거 (다른 역할 탭에 영향 없음)
 */
export function logoutUser(options = {}) {
  const context = options.context ?? getAuthContext();
  localStorage.removeItem(_keyForContext(context));
  if (context === "admin") {
    try { sessionStorage.removeItem("eruso_admin_secondary_token"); } catch { /* ignore */ }
  }
}

/** 양쪽 세션 모두 제거 */
export function logoutAllUsers() {
  localStorage.removeItem(ADMIN_KEY);
  localStorage.removeItem(USER_KEY);
  try { sessionStorage.removeItem("eruso_admin_secondary_token"); } catch { /* ignore */ }
}

// ── JWT 토큰 관리 ────────────────────────────────────────────────

export function loginUserWithToken(userPayload, accessToken, refreshToken, options = {}) {
  return loginUser(
    {
      ...userPayload,
      access_token: accessToken || null,
      refresh_token: refreshToken || null,
    },
    options
  );
}

export function getAccessToken(options = {}) {
  const user = getCurrentUser(options);
  if (user?.access_token) return user.access_token;

  // 경로 세션에 토큰이 없어도(구버전 로그인·관리자 폴백) 다른 키에서 JWT 사용
  const admin = _readStoredUser(ADMIN_KEY);
  if (admin?.access_token) return admin.access_token;
  const regular = _readStoredUser(USER_KEY);
  if (regular?.access_token) return regular.access_token;
  return null;
}

export function updateAccessToken(newToken, options = {}) {
  const context = options.context ?? getAuthContext();
  const key = _keyForContext(context);
  const user = _readStoredUser(key);
  if (!user) return;
  localStorage.setItem(
    key,
    JSON.stringify({ ...user, access_token: newToken, session_scope: context })
  );
}

// ── 권한 확인 ────────────────────────────────────────────────────

export function isAdmin(user) {
  const u = normalizeAuthUser(user || {});
  const role = String(u.role || "").trim().toLowerCase();
  const userType = String(u.user_type || u.userType || "").trim().toLowerCase();
  const loginId = String(u.login_id || u.loginId || "").trim().toLowerCase();
  const name = String(u.name || "").trim().toLowerCase();
  return (
    role === "admin" ||
    role === "staff" ||
    role === "superadmin" ||
    role === "administrator" ||
    userType === "admin" ||
    userType === "staff" ||
    userType === "superadmin" ||
    loginId === "admin" ||
    name === "admin"
  );
}

/** 가족 초대 입장 계정 — 소유자 운영(가족등록·요금·편집) 불가, 열람만 */
export function isFamilyMemberAccount(user) {
  const u = normalizeAuthUser(user || {});
  if (u.is_family_member === true || u.isFamilyMember === true) return true;
  if (String(u.account_kind || u.accountKind || "").toLowerCase() === "family_member") {
    return true;
  }
  return String(u.provider || "").trim().toLowerCase() === "family_invite";
}

export function isLoggedIn(options = {}) {
  return !!getCurrentUser(options);
}

/**
 * 마이페이지 등에서 관리자 워크플로우인지 판별.
 * Layout → /mypage?from=admin 또는 location.state.adminContext
 */
export function isAdminMypageContext(location) {
  if (!location) return false;
  if (location.state?.adminContext) return true;
  const from = new URLSearchParams(location.search || "").get("from");
  if (from === "admin") return true;
  const adminSession = getCurrentUser({ context: "admin" });
  const userSession = getCurrentUser({ context: "user" });
  return !!(adminSession && isAdmin(adminSession) && !userSession);
}

/**
 * 홈(메인) 경로 — 관리자 워크플로우면 /admin/home, 일반 사용자면 /home
 */
export function resolveHomePath(options = {}) {
  const fromAdminQuery =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("from") === "admin";
  const adminContext = options.adminContext === true || fromAdminQuery;

  const userSession = getCurrentUser({ context: "user" });
  const adminSession = getCurrentUser({ context: "admin" });

  // 관리자 콘솔 편집·관리자 세션이면 사용자 /home(등록 추모관)으로 보내지 않음
  if (adminContext && adminSession && isAdmin(adminSession)) {
    return "/admin/home";
  }
  if (adminSession && isAdmin(adminSession) && !userSession) {
    return "/admin/home";
  }
  return "/home";
}

// ── 기본 추모관 ──────────────────────────────────────────────────

export function getDefaultMemorialRoomId(userId) {
  if (!userId) return "";
  return localStorage.getItem(`${DEFAULT_MEMORIAL_ROOM_KEY}_${userId}`) || "";
}

export function setDefaultMemorialRoomId(userId, roomId) {
  if (!userId || !roomId) return;
  localStorage.setItem(`${DEFAULT_MEMORIAL_ROOM_KEY}_${userId}`, String(roomId));
}

export function removeDefaultMemorialRoomId(userId) {
  if (!userId) return;
  localStorage.removeItem(`${DEFAULT_MEMORIAL_ROOM_KEY}_${userId}`);
}

// ── 탭 간 세션 동기화 (storage 이벤트) ───────────────────────────

/**
 * 같은 컨텍스트(admin↔admin, user↔user) 탭만 동기화.
 */
export function initStorageSync({ onLogin, onLogout } = {}) {
  const handler = (e) => {
    if (e.key !== ADMIN_KEY && e.key !== USER_KEY) return;

    const context = getAuthContext();
    const relevantKey = _keyForContext(context);
    if (e.key !== relevantKey) return;

    if (!e.newValue) {
      onLogout?.();
    } else if (!e.oldValue) {
      try {
        const user = normalizeAuthUser(JSON.parse(e.newValue));
        onLogin?.(user);
      } catch {
        /* ignore */
      }
    }
  };

  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
