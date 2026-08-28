/**
 * src/theme/tokens.js
 * eruso Design System — React Native 토큰
 * v0.2 (2026-06-29) — 디자인 핸드오프 기준
 * v0.3 — Android One UI / iOS HIG 플랫폼 라운드·버튼 통일
 *
 * 디자인 시스템 원본: docs/design/2026-06-29_design_handoff_eruso_platform_v0.2/
 */
import { Platform } from "react-native";

const _isIOS = Platform.OS === "ios";

/* ── Colors ─────────────────────────────────────────────────── */
export const Colors = {
  // ── Primary Navy ──────────────────────────────────────────────
  navy900: "#1F3556",
  navy800: "#243F66",
  navy700: "#304D73",
  navy600: "#3D5A80",
  navy500: "#4A6B96",
  navy300: "#8FA4C1",
  navy200: "#B8C9DC",
  navy100: "#D6E3EF",
  navy50:  "#EBF0F7",

  // ── Gold ──────────────────────────────────────────────────────
  gold700: "#A8873A",
  gold600: "#C7A65B",   // ★ CTA 골드
  gold500: "#D4B472",
  gold400: "#DFC38C",
  gold300: "#E9D4A8",
  gold200: "#F0E0C0",
  gold100: "#F7EED8",
  gold50:  "rgba(199,166,91,0.08)",  // 칩/아이콘 배경

  // ── Cream / Paper ─────────────────────────────────────────────
  cream50:  "#FAF8F5",  // ★ 배경
  cream100: "#F5F1E8",
  cream200: "#EDE7D8",
  paper:    "#F7F5F2",  // ★ 카드 배경

  // ── Neutral ───────────────────────────────────────────────────
  fog:      "#EAECEF",
  mist:     "#D1D5DB",
  lavender: "#E8EAF6",
  sage:     "#E8F5E9",
  rose:     "#FBE9E7",
  cyan:     "#20BFEE",

  // ── Ink (텍스트) ─────────────────────────────────────────────
  ink900: "#1F2937",
  ink700: "#374151",
  ink600: "#4B5563",
  ink500: "#6B7280",
  ink400: "#9CA3AF",
  ink300: "#D1D5DB",
  ink200: "#E5E7EB",
  ink100: "#F3F4F6",

  // ── Semantic ──────────────────────────────────────────────────
  success:   "#34A853",
  warning:   "#FBBC04",
  danger:    "#C25450",
  info:      "#4285F4",

  // ── Glass ─────────────────────────────────────────────────────
  glassWhite:  "rgba(255,255,255,0.72)",
  glassSheet:  "rgba(255,255,255,0.78)",   // ★ v0.2 글래스 카드 배경 (auth/card)
  glassBorder: "rgba(199,166,91,0.25)",
  glassDark:   "rgba(13,24,41,0.72)",

  // ── Misc ──────────────────────────────────────────────────────
  bgCardAlt:   "#1A2D4A",
  textOnGold:  "#1F3556",
  overlay:     "rgba(0,0,0,0.65)",
  dangerBorder:"rgba(194,84,80,0.6)",
  dangerBg:    "rgba(194,84,80,0.08)",

  // ── v0.2 시멘틱 별칭 ─────────────────────────────────────────
  fg2:         "#9CA3AF",  // divider/placeholder 텍스트 (= ink400)

  // ── @deprecated (v0.1 → v0.2 하위호환 별칭) ──────────────────
  gold:          "#C7A65B",
  amber:         "#C7A65B",
  bg:            "#1F3556",
  navy:          "#1F3556",
  dark:          "#1F3556",
  text:          "#F5F1E8",
  textPrimary:   "#1F2937",
  textSecondary: "#9CA3AF",
  border:        "rgba(199,166,91,0.25)",
  card:          "#F7F5F2",
  bgCard:        "#1F3556",
  bgPrimary:     "#FAF8F5",
  bgSecondary:   "#F7F5F2",
  goldDim:       "rgba(199,166,91,0.45)",
  goldBorder:    "rgba(199,166,91,0.30)",
  divider:       "rgba(199,166,91,0.20)",
  tabActive:     "#C7A65B",
  tabInactive:   "#6B7280",
  tabBar:        "#1F3556",
};

/* ── Spacing (4px base scale) ─────────────────────────────────── */
export const Spacing = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  24,
  xxl: 32,
  xxxl: 40,
  "2xl": 32,  // Spacing['2xl'] 별칭
  // 별칭
  1:  4,   2:  8,  3:  12, 4:  16,
  5:  20,  6:  24, 8:  32, 10: 40,
  12: 48,  16: 64, 20: 80,
};

/* ── Border Radius ────────────────────────────────────────────── */
// NOTE: 시멘틱 button/input/card는 platform.js에서 OS별 오버라이드 권장
// (Android One UI: 더 둥글게 / iOS: 중간 라운드)
export const Radius = {
  xs:   2,
  sm:   2,
  md:   2,
  lg:   2,
  xl:   2,
  xxl:  2,
  full: 999,  // 원형 아바타만
  card:   2,
  button: 2,
  buttonSm: 2,
  input:  2,
  pill:   2,
};

/* ── Shadows ──────────────────────────────────────────────────── */
// React Native는 단일 shadow만 지원 — 가장 가까운 값으로 근사
export const Shadows = {
  xs: {
    shadowColor: "#1F3556",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: "#1F3556",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  md: {
    shadowColor: "#1F3556",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  lg: {
    shadowColor: "#1F3556",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.10,
    shadowRadius: 32,
    elevation: 8,
  },
  xl: {
    shadowColor: "#1F3556",
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.14,
    shadowRadius: 56,
    elevation: 16,
  },
  gold: {
    shadowColor: "#C7A65B",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 6,
  },
  // v0.2 글래스 카드 그림자 (navy900 기반, 부드러운 확산)
  glass: {
    shadowColor: "#1F3556",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
};

/* ── Typography ───────────────────────────────────────────────── */
export const Typography = {
  display1: { fontSize: 56, fontWeight: "700", lineHeight: 64,  letterSpacing: -0.022 * 56 },
  display2: { fontSize: 44, fontWeight: "700", lineHeight: 52,  letterSpacing: -0.02 * 44 },
  h1:       { fontSize: 36, fontWeight: "700", lineHeight: 44,  letterSpacing: -0.018 * 36 },
  h2:       { fontSize: 28, fontWeight: "600", lineHeight: 36,  letterSpacing: -0.014 * 28 },
  h3:       { fontSize: 22, fontWeight: "600", lineHeight: 30,  letterSpacing: -0.012 * 22 },
  h4:       { fontSize: 18, fontWeight: "600", lineHeight: 25,  letterSpacing: -0.01 * 18 },
  bodyLg:   { fontSize: 17, fontWeight: "400", lineHeight: 28,  letterSpacing: -0.011 * 17 },
  body:     { fontSize: 15, fontWeight: "400", lineHeight: 24,  letterSpacing: -0.011 * 15 },
  bodySm:   { fontSize: 14, fontWeight: "400", lineHeight: 22 },
  caption:  { fontSize: 12, fontWeight: "400", lineHeight: 18 },
  label:    { fontSize: 13, fontWeight: "500", lineHeight: 18 },
  btn:      { fontSize: 15, fontWeight: "500", lineHeight: 15,  letterSpacing: -0.008 * 15 },
  btnLg:    { fontSize: 16, fontWeight: "700", lineHeight: 16 },
  btnSm:    { fontSize: 14, fontWeight: "600", lineHeight: 14 },
  overline: { fontSize: 11, fontWeight: "500", lineHeight: 13,  letterSpacing: 0.18 * 11 },

  /* ── size 단축 별칭 — StyleSheet 인라인에서 편하게 참조 ── */
  size: {
    xs:   11,  // overline
    sm:   12,  // caption
    base: 15,  // body
    md:   15,
    lg:   17,  // bodyLg
    xl:   22,  // h3
    xxl:  28,  // h2
  },
};

/* ── Preset Components ────────────────────────────────────────── */
// NOTE: Colors 객체를 직접 참조하지 않고 리터럴 사용
// (Hermes 번들링 시 동일 모듈 내 forward-reference 평가 순서 문제 방지)
export const Preset = {
  // 기본 입력 필드
  input: {
    height: 52,
    backgroundColor: "#FAF8F5",   // Colors.cream50
    borderWidth: 1,
    borderColor: "#E5E7EB",        // Colors.ink200
    borderRadius: 2,              // Radius.input
    paddingHorizontal: 16,
    color: "#1F2937",              // Colors.ink900
    fontSize: 15,
  },
  // Primary CTA (골드) — AppButton 권장; 레거시 TouchableOpacity용
  primaryButton: {
    height: 52,
    borderRadius: 2,
    backgroundColor: "#C7A65B",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  // Secondary (아웃라인)
  secondaryButton: {
    height: 52,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: "#C7A65B",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
    paddingHorizontal: 20,
  },
  // Navy 버튼
  navyButton: {
    height: 52,
    borderRadius: 2,
    backgroundColor: "#304D73",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  // 카드 기본
  card: {
    backgroundColor: "#F7F5F2",
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.08)",
  },
  // 글래스 카드
  glassCard: {
    backgroundColor: "rgba(255,255,255,0.72)",
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(199,166,91,0.25)",
  },
};

/* ── Animation Durations (ms) ─────────────────────────────────── */
export const Duration = {
  fast:   180,   // 일반 인터랙션
  normal: 280,   // 강조
  slow:   420,   // 페이지 트랜지션
};

/* ── Z-Index ──────────────────────────────────────────────────── */
export const ZIndex = {
  base:    0,
  card:    10,
  overlay: 100,
  modal:   200,
  toast:   300,
};

