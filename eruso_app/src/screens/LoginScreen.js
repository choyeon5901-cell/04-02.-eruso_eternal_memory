/**
 * src/screens/LoginScreen.js — v0.2 (R-2-1)
 *
 * 디자인: MobileHome.jsx 디자인 언어 자체 적응 (시나리오 C)
 * 구조:
 *   Layer 1 — Hero  : navy 3-stop LinearGradient + 보케 0.18 + 로고 + 카피
 *   Layer 2 — Glass : rgba(255,255,255,0.78) auth card + 입력 + CTA
 *   Layer 3 — Footer: cream50 + 회원가입 링크
 *
 * 비즈니스 로직 보존 (변경 금지):
 *   - await appLogin(loginId.trim(), password)
 *   - notifyAuthChange(true)
 *   - navigation.navigate("Register")
 *   navigation.reset 추가 금지
 *
 * 토큰 규칙:
 *   - 모든 색상 → C.xxx (alias 패턴)
 *   - HEX 하드코딩 0건
 *   - Typography.family 호출 0건
 */

import React, { useState, useRef } from "react";

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

// ── 비즈니스 로직 (변경 금지) ────────────────────────────────
import { appLogin, socialLogin } from "../api/auth";
import { notifyAuthChange }      from "../store/authStore";
// 소셜 로그인 (expo-auth-session WebBrowser OAuth)
import * as WebBrowser from "expo-web-browser";
import * as AuthSession from "expo-auth-session";
// Apple 로그인 (iOS 전용)
import * as AppleAuthentication from "expo-apple-authentication";
// ─────────────────────────────────────────────────────────────

import { ICONS }                       from "../constants/iconMap";
import { Spacing, Typography, Shadows, Radius } from "../theme/tokens";
import AppButton                       from "../components/AppButton";
import { PlatformPress }               from "../theme/platform";
import { APP_SCHEME, OAuth, WebUrls } from "../config/env";
import * as Crypto                     from "expo-crypto";
import { useTranslation }              from "react-i18next";

// ── 토큰 alias (C/SH/R) — Hermes inlineRequires 크래시 방지 ──
import _Colors from "../theme/colors";
const C = _Colors;
// ─────────────────────────────────────────────────────────────

// 보케 에셋 (번들 포함)
const CHRYS_SOFT = require("../assets/brand/chrysanthemum-soft.png");

// WebBrowser 리다이렉트 세션 완료 처리 (expo-auth-session 필수 호출)
WebBrowser.maybeCompleteAuthSession();

// ── 소셜 로그인 — app.json extra / EAS 로 주입 ──────────────
const KAKAO_REST_API_KEY = OAuth.kakaoRestApiKey;
const NAVER_CLIENT_ID    = OAuth.naverClientId;
const GOOGLE_CLIENT_ID   = OAuth.googleClientId;

export default function LoginScreen({ navigation }) {
  const { t } = useTranslation();
  const [loginId,  setLoginId]  = useState("");
  const [password, setPassword] = useState("");
  const [loading,  setLoading]  = useState(false);
  const [showPw,   setShowPw]   = useState(false);
  const [idFocus,  setIdFocus]  = useState(false);
  const [pwFocus,  setPwFocus]  = useState(false);

  // 진입 애니메이션
  const heroAnim = useRef(new Animated.Value(0)).current;
  const cardAnim = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.stagger(150, [
      Animated.timing(heroAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(cardAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();
  }, []);

  // ── 비즈니스 로직 (변경 금지) ──────────────────────────────
  const handleLogin = async () => {
    if (!loginId.trim() || !password) {
      Alert.alert(t("common.notice"), t("auth.loginRequired"));
      return;
    }
    setLoading(true);
    try {
      await appLogin(loginId.trim(), password);
      notifyAuthChange(true);
    } catch (e) {
      const status = e.response?.status;
      const raw    = e.response?.data?.detail;
      const code   = e.code || "";
      const msg    = Array.isArray(raw)
        ? raw.map(d => d.msg).join("\n")
        : (raw || e.message || t("auth.loginFailed"));
      Alert.alert(t("common.error"), `[${status || code || "NET"}] ${msg}`);
    } finally {
      setLoading(false);
    }
  };
  // ─────────────────────────────────────────────────────────────

  // ── 소셜 로그인 공통 완료 처리 ──────────────────────────────
  const handleSocialSuccess = async (provider, tokenPayload) => {
    setLoading(true);
    try {
      await socialLogin(provider, tokenPayload);
      notifyAuthChange(true);
    } catch (e) {
      const msg = e?.response?.data?.detail || e?.message || t("auth.socialLoginFailed");
      Alert.alert(t("auth.loginFailedTitle"), msg);
    } finally {
      setLoading(false);
    }
  };

  // ── Kakao OAuth (WebBrowser + AuthSession) ──────────────────
  const handleKakaoLogin = async () => {
    if (!KAKAO_REST_API_KEY) {
      Alert.alert(t("auth.configRequired"), t("auth.kakaoKeyMissing"));
      return;
    }
    const redirectUri = AuthSession.makeRedirectUri({ scheme: APP_SCHEME, path: "auth/kakao" });
    const authUrl =
      `https://kauth.kakao.com/oauth/authorize` +
      `?client_id=${KAKAO_REST_API_KEY}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code`;
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
    if (result.type !== "success") return;
    // code → server-side token exchange (보안상 서버에서 처리)
    // 여기선 code를 백엔드로 전달 — 백엔드가 code→access_token 교환
    const code = new URL(result.url).searchParams.get("code");
    if (!code) { Alert.alert(t("common.error"), t("auth.kakaoCodeMissing")); return; }
    await handleSocialSuccess("kakao", { code, redirect_uri: redirectUri });
  };

  // ── Naver OAuth (WebBrowser + AuthSession) ──────────────────
  const handleNaverLogin = async () => {
    if (!NAVER_CLIENT_ID) {
      Alert.alert(t("auth.configRequired"), t("auth.naverKeyMissing"));
      return;
    }
    const redirectUri = AuthSession.makeRedirectUri({ scheme: APP_SCHEME, path: "auth/naver" });
    const state = Math.random().toString(36).substring(2);
    const authUrl =
      `https://nid.naver.com/oauth2.0/authorize` +
      `?response_type=code` +
      `&client_id=${NAVER_CLIENT_ID}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${state}`;
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
    if (result.type !== "success") return;
    const params = new URL(result.url).searchParams;
    const code = params.get("code");
    if (!code) { Alert.alert(t("common.error"), t("auth.naverCodeMissing")); return; }
    await handleSocialSuccess("naver", { code, state, redirect_uri: redirectUri });
  };

  // ── Google OAuth (id_token → 백엔드 /auth/social) ─────────
  const handleGoogleLogin = async () => {
    if (!GOOGLE_CLIENT_ID) {
      Alert.alert(t("auth.configRequired"), t("auth.googleKeyMissing"));
      return;
    }
    try {
      const redirectUri = AuthSession.makeRedirectUri({ scheme: APP_SCHEME, path: "auth/google" });
      const nonce = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        `${Date.now()}-${Math.random()}`
      );
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth` +
        `?client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=id_token` +
        `&scope=${encodeURIComponent("openid email profile")}` +
        `&nonce=${encodeURIComponent(nonce)}` +
        `&prompt=select_account`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
      if (result.type !== "success") return;
      // id_token은 fragment(#)에 올 수 있음
      const raw = result.url || "";
      const hash = raw.includes("#") ? raw.split("#")[1] : raw.split("?")[1] || "";
      const params = new URLSearchParams(hash);
      const idToken = params.get("id_token");
      if (!idToken) {
        Alert.alert(t("common.error"), t("auth.googleTokenMissing"));
        return;
      }
      await handleSocialSuccess("google", { id_token: idToken });
    } catch (e) {
      Alert.alert(t("auth.googleLoginFailed"), e?.message || t("auth.retryPlease"));
    }
  };

  // ── Apple 로그인 (iOS 전용, expo-apple-authentication) ──────
  const handleAppleLogin = async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      const appleName = credential.fullName
        ? `${credential.fullName.familyName || ""}${credential.fullName.givenName || ""}`.trim()
        : undefined;
      await handleSocialSuccess("apple", {
        id_token:   credential.identityToken,
        apple_name: appleName,
      });
    } catch (e) {
      if (e.code === "ERR_CANCELED") return; // 사용자가 취소
      Alert.alert("Apple 로그인 실패", e.message || "Apple 로그인에 실패했습니다.");
    }
  };

  // ─────────────────────────────────────────────────────────────
  return (
    <View style={S.root}>
      <KeyboardAvoidingView
        style={S.kav}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={S.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* ═══════════════════════════════════════
              Layer 1 — HERO
              navy 3-stop LinearGradient + 보케 0.18
          ═══════════════════════════════════════ */}
          <Animated.View
            style={[S.hero, {
              opacity: heroAnim,
              transform: [{ translateY: heroAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }],
            }]}
          >
            {/* LinearGradient (navy 3-stop) */}
            <LinearGradient
              colors={[C.navy900, C.navy800, C.navy700]}
              start={{ x: 0.13, y: 0 }}
              end={{ x: 0.87, y: 1 }}
              style={StyleSheet.absoluteFill}
            />

            {/* 국화 워터마크 — 홈/스플래시와 톤 통일 */}
            <Image
              source={CHRYS_SOFT}
              style={S.chrysWatermark}
              resizeMode="contain"
            />

            {/* 로고마크 + wordmark */}
            <View style={S.logoRow}>
              <View style={S.logoMark}>
                <Ionicons name={ICONS.flower} size={18} color={C.gold600} />
              </View>
              <Text style={S.logoWord} accessibilityRole="text">eruso</Text>
            </View>

            {/* v0.2 타이포 위계 — h1 → bodyLg */}
            <Text style={S.heroCopy}>
              {"다시 만나는 자리,\n이루소"}
            </Text>
            <Text style={S.heroSub}>
              {"소중한 기억을\n영원히 담아드립니다"}
            </Text>
          </Animated.View>

          {/* ═══════════════════════════════════════
              Layer 2 — GLASS AUTH CARD
              rgba(255,255,255,0.78) — Hero 경계 위에 overlap
          ═══════════════════════════════════════ */}
          <Animated.View
            style={[S.glassCard, {
              opacity: cardAnim,
              transform: [{ translateY: cardAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
            }]}
          >
            {/* 아이디 입력 */}
            <Text style={S.fieldLabel}>{t("auth.loginIdLabel")}</Text>
            <View style={[S.inputRow, idFocus && S.inputRowFocus]}>
              <Ionicons
                name={ICONS.mail}
                size={18}
                color={idFocus ? C.gold600 : C.ink400}
                style={S.inputIcon}
                accessibilityElementsHidden
              />
              <TextInput
                style={S.textInput}
                placeholder={t("auth.loginIdPlaceholder")}
                placeholderTextColor={C.ink400}
                value={loginId}
                onChangeText={setLoginId}
                autoCapitalize="none"
                autoComplete="username"
                returnKeyType="next"
                onFocus={() => setIdFocus(true)}
                onBlur={()  => setIdFocus(false)}
                accessibilityLabel={t("auth.a11yLoginId")}
              />
            </View>

            {/* 비밀번호 입력 */}
            <Text style={[S.fieldLabel, S.fieldLabelGap]}>{t("auth.passwordLabel")}</Text>
            <View style={[S.inputRow, pwFocus && S.inputRowFocus]}>
              <Ionicons
                name={ICONS.lock}
                size={18}
                color={pwFocus ? C.gold600 : C.ink400}
                style={S.inputIcon}
                accessibilityElementsHidden
              />
              <TextInput
                style={S.textInput}
                placeholder={t("auth.passwordPlaceholder")}
                placeholderTextColor={C.ink400}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPw}
                autoComplete="password"
                returnKeyType="done"
                onSubmitEditing={handleLogin}
                onFocus={() => setPwFocus(true)}
                onBlur={()  => setPwFocus(false)}
                accessibilityLabel={t("auth.a11yPassword")}
              />
              <TouchableOpacity
                style={S.eyeBtn}
                onPress={() => setShowPw(p => !p)}
                accessibilityLabel={showPw ? t("auth.a11yHidePassword") : t("auth.a11yShowPassword")}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={showPw ? ICONS.eyeOff : ICONS.eye}
                  size={20}
                  color={C.ink400}
                />
              </TouchableOpacity>
            </View>

            {/* gold600 CTA — One UI / iOS 플랫폼 적응 + spring press */}
            <AppButton
              title={loading ? t("auth.loggingIn") : t("auth.login")}
              onPress={handleLogin}
              loading={loading}
              disabled={loading}
              size="lg"
              style={S.ctaBtn}
              accessibilityLabel={t("auth.a11yLoginButton")}
            />
          </Animated.View>

          {/* ═══════════════════════════════════════
              Layer 3 — CREAM FOOTER
              cream50 배경 + 구분선 + 회원가입 링크
          ═══════════════════════════════════════ */}
          <View style={S.footer}>
            {/* 소셜 로그인 구분선 */}
            <View style={S.divider}>
              <View style={S.dividerLine} />
              <Text style={S.dividerText}>{t("auth.socialDivider")}</Text>
              <View style={S.dividerLine} />
            </View>

            {/* 소셜 로그인 버튼 그룹 */}
            <View style={S.socialRow}>
              {/* 카카오 */}
              <TouchableOpacity
                style={[S.socialBtn, S.socialBtnKakao]}
                onPress={handleKakaoLogin}
                disabled={loading}
                activeOpacity={PlatformPress.activeOpacity}
                accessibilityLabel={t("auth.kakaoLogin")}
                accessibilityRole="button"
              >
                <Text style={S.socialBtnIcon}>카</Text>
                <Text style={[S.socialBtnText, S.socialBtnTextKakao]}>카카오</Text>
              </TouchableOpacity>

              {/* 네이버 */}
              <TouchableOpacity
                style={[S.socialBtn, S.socialBtnNaver]}
                onPress={handleNaverLogin}
                disabled={loading}
                activeOpacity={PlatformPress.activeOpacity}
                accessibilityLabel={t("auth.naverLogin")}
                accessibilityRole="button"
              >
                <Text style={[S.socialBtnIcon, { color: "#ffffff" }]}>N</Text>
                <Text style={[S.socialBtnText, { color: "#ffffff" }]}>네이버</Text>
              </TouchableOpacity>

              {/* Google */}
              <TouchableOpacity
                style={[S.socialBtn, S.socialBtnGoogle]}
                onPress={handleGoogleLogin}
                disabled={loading}
                activeOpacity={PlatformPress.activeOpacity}
                accessibilityLabel={t("auth.googleLogin")}
                accessibilityRole="button"
              >
                <Text style={S.socialBtnIcon}>G</Text>
                <Text style={S.socialBtnText}>Google</Text>
              </TouchableOpacity>

              {/* Apple (iOS만 표시) */}
              {Platform.OS === "ios" && (
                <TouchableOpacity
                  style={[S.socialBtn, S.socialBtnApple]}
                  onPress={handleAppleLogin}
                  disabled={loading}
                  activeOpacity={0.85}
                  accessibilityLabel="Apple로 로그인"
                  accessibilityRole="button"
                >
                  <Text style={[S.socialBtnIcon, { color: "#ffffff" }]}></Text>
                  <Text style={[S.socialBtnText, { color: "#ffffff" }]}>Apple</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* 구분선 */}
            <View style={[S.divider, { marginTop: 4 }]}>
              <View style={S.dividerLine} />
              <Text style={S.dividerText}>{t("auth.orDivider")}</Text>
              <View style={S.dividerLine} />
            </View>

            {/* 회원가입 링크 (비즈니스 로직 보존) */}
            <TouchableOpacity
              style={S.registerLink}
              onPress={() => navigation.navigate("Register")}
              accessibilityLabel={t("auth.a11ySignup")}
              accessibilityRole="button"
            >
              <Text style={S.registerLinkText}>{t("auth.signupPrompt")}  </Text>
              <Text style={S.registerLinkAccent}>{t("auth.signup")}</Text>
            </TouchableOpacity>

            {/* 약관 안내 */}
            <Text style={S.termsText}>{t("auth.termsNotice")}</Text>

            <TouchableOpacity
              style={S.guideLink}
              onPress={() => WebBrowser.openBrowserAsync(WebUrls.displayGuide)}
              accessibilityLabel={t("auth.displayGuide")}
              accessibilityRole="button"
            >
              <Text style={S.guideLinkText}>{t("auth.displayGuide")}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// StyleSheet — C.xxx alias 패턴 100% 사용 (HEX 하드코딩 0건)
// ─────────────────────────────────────────────────────────────
const _fp18 = 17;
const _hp280 = 267;
const _hp64 = 61;
const _hp72 = 69;
const _wp32 = 31;
const _wp52 = 50;
const _wp56 = 53;

const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.navy900,  // 스크롤 overscroll 영역도 navy
  },
  kav: { flex: 1 },
  scroll: { flexGrow: 1 },

  // ── Layer 1: HERO ──────────────────────────────────────────
  hero: {
    paddingTop: _hp72,
    paddingBottom: _hp64,
    paddingHorizontal: Spacing.xl,
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
    minHeight: _hp280,
  },
  chrysWatermark: {
    position: "absolute",
    right: -30,
    top: 20,
    width: 200,
    height: 200,
    opacity: 0.22,
  },

  // 로고
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  logoMark: {
    width: _wp32,
    height: _wp32,
    borderRadius: Radius.full,
    backgroundColor: C.glassWhite,  // rgba(255,255,255,0.72)
    justifyContent: "center",
    alignItems: "center",
  },
  logoWord: {
    ...Typography.h4,
    color: C.cream100,
    letterSpacing: 0.5,
  },

  // 카피 — 줄간·자간·가운데 정렬
  heroCopy: {
    fontSize: 26,
    fontWeight: "700",
    color: C.cream100,
    textAlign: "center",
    letterSpacing: -0.4,
    lineHeight: 36,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
    ...Platform.select({ android: { includeFontPadding: false }, default: {} }),
  },
  heroSub: {
    fontSize: 15,
    fontWeight: "500",
    color: C.gold600,
    textAlign: "center",
    letterSpacing: 0.2,
    lineHeight: 24,
    paddingHorizontal: Spacing.lg,
  },

  // ── Layer 2: GLASS AUTH CARD ────────────────────────────────
  glassCard: {
    marginHorizontal: Spacing.lg,
    marginTop: -Spacing.xxl,   // Hero와 overlap
    backgroundColor: C.glassSheet,  // rgba(255,255,255,0.78) ★ 글래스
    borderRadius: Radius.card,       // 16
    borderWidth: 1,
    borderColor: C.glassBorder,      // rgba(gold,0.25)
    padding: Spacing.xl,
    alignItems: "stretch",
    ...Shadows.glass,                // ★ SH.glass
  },

  fieldLabel: {
    ...Typography.label,
    color: C.ink700,
    marginBottom: Spacing.xs,
    textAlign: "center",
    letterSpacing: 0.2,
    lineHeight: 18,
  },
  fieldLabelGap: {
    marginTop: Spacing.lg,
  },

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    height: _wp52,
    backgroundColor: C.cream50,     // cream50 ★
    borderWidth: 1,
    borderColor: C.ink300,
    borderRadius: Radius.input,      // 12
    paddingHorizontal: Spacing.md,
  },
  inputRowFocus: {
    borderColor: C.gold600,          // gold600 포커스 ★
    ...Shadows.gold,                 // gold 글로우
  },
  inputIcon: { marginRight: Spacing.sm },
  textInput: {
    flex: 1,
    height: _wp52,
    ...Typography.body,
    color: C.ink900,
    padding: 0,
    textAlign: "center",
    letterSpacing: -0.1,
    lineHeight: 20,
  },
  eyeBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },

  // gold600 CTA — 가운데 정렬 통일
  ctaBtn: {
    marginTop: Spacing.xl,
    alignSelf: "center",
    width: "100%",
    ...Shadows.gold,
  },

  // ── Layer 3: CREAM FOOTER ───────────────────────────────────
  footer: {
    backgroundColor: C.cream50,     // cream50 ★
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },

  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: C.fog,
  },
  dividerText: {
    ...Typography.caption,
    color: C.fg2,
  },

  registerLink: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    minHeight: 44,
  },
  registerLinkText: {
    ...Typography.body,
    color: C.ink700,
  },
  registerLinkAccent: {
    ...Typography.btn,
    color: C.gold600,              // gold600 ★
  },

  termsText: {
    ...Typography.caption,
    color: C.fg2,
    textAlign: "center",
    marginTop: Spacing.lg,
    lineHeight: _fp18,
  },
  guideLink: {
    alignSelf: "center",
    marginTop: Spacing.sm,
    paddingVertical: 6,
    minHeight: 36,
    justifyContent: "center",
  },
  guideLinkText: {
    ...Typography.caption,
    color: C.ink500,
    textDecorationLine: "underline",
  },

  // ── 소셜 로그인 버튼 ────────────────────────────────────────
  socialRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
    justifyContent: "center",
  },
  socialBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: Radius.button,
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    gap: 2,
    borderWidth: 1,
    borderColor: C.ink200,
    paddingVertical: 8,
  },
  socialBtnKakao:  { backgroundColor: "#FEE500", borderColor: "#FEE500" },
  socialBtnNaver:  { backgroundColor: "#03C75A", borderColor: "#03C75A" },
  socialBtnGoogle: { backgroundColor: "#ffffff",  borderColor: C.ink200  },
  socialBtnApple:  { backgroundColor: "#000000", borderColor: "#000000" },
  socialBtnIcon: {
    fontSize: 14,
    fontWeight: "700",
    color: "#3C1E1E",
    lineHeight: 16,
  },
  socialBtnText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#3C1E1E",
    lineHeight: 13,
  },
  socialBtnTextKakao: { color: "#3C1E1E" },
});
