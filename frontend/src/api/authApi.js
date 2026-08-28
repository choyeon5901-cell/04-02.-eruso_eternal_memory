// frontend/src/api/authApi.js
import API from "./api";

export async function loginWithPassword({ userId, email, password }) {
  try {
    // JSON 방식으로 전송 (서버가 LoginRequest 스키마 사용)
    const response = await API.post("/auth/login", {
      login_id: userId || email,
      password,
    });

    const data = response.data;
    // 서버가 user 객체 안에 토큰을 포함해 반환하는 경우 대응
    const user         = data.user || data;
    const access_token = data.access_token || user.access_token || null;
    const refresh_token= data.refresh_token || user.refresh_token || null;

    return {
      user,
      rooms:           data.rooms           || [],
      default_room_id: data.default_room_id || null,
      access_token,
      refresh_token,
    };
  } catch (error) {
    if (error.response?.data?.detail) {
      const detail = error.response.data.detail;
      const msg = typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map(d => d.msg || d).join(", ")
          : detail.msg || "로그인 실패";
      throw new Error(msg);
    }
    throw error;
  }
}

export async function signupUser(data) {
  const response = await API.post("/auth/signup", {
    login_id:             data.loginId,
    password:             data.password,
    password_confirm:     data.passwordConfirm,
    name:                 data.name,
    phone:                data.phone,
    email:                data.email,
    provider:             data.provider             || "local",
    provider_id:          data.providerId           || data.loginId,
    user_type:            data.userType             || "visitor",
    verification_level:   data.verificationLevel    || "level1_view",
    relation_to_deceased: data.relationToDeceased   || "",
    plan_code:            data.planCode             || "FREE",
    agree_service_terms:  data.agreeServiceTerms    ?? data.agree_service_terms ?? false,
    agree_privacy_policy: data.agreePrivacyPolicy   ?? data.agree_privacy_policy ?? false,
    agree_privacy:        data.agreePrivacy         ?? data.agree_privacy ?? false,
    agree_marketing:      data.agreeMarketing       ?? data.agree_marketing ?? false,
    terms_version:        data.termsVersion         ?? data.terms_version ?? "",
  });
  const body = response.data || {};
  return {
    ...(body.user || body),
    selected_plan: body.selected_plan || body.user?.selected_plan || data.planCode || "FREE",
    payment_required: !!body.payment_required,
    upsell_plan: body.upsell_plan || body.user?.upsell_plan || null,
    access_token: body.access_token || body.user?.access_token,
    refresh_token: body.refresh_token || body.user?.refresh_token,
  };
}

/** 아이디 중복 확인 — { available, message, reason, login_id } */
export async function checkLoginId(loginId) {
  const response = await API.get("/auth/check-login-id", {
    params: { login_id: String(loginId || "").trim() },
  });
  return response.data;
}

export const findLoginId = (data) =>
  API.post("/auth/find-id", { name: data.name, phone: data.phone });

export const findPassword = (data) =>
  API.post("/auth/find-password", {
    login_id: data.loginId,
    name:     data.name,
    phone:    data.phone,
  });
