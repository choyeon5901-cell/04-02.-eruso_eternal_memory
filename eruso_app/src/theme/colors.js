/**
 * src/theme/colors.js
 * eruso 색상 상수 — 순수 객체 리터럴 (import 없음)
 * Hermes 번들링 시 모듈 평가 순서 문제 방지용으로 tokens.js에서 분리
 *
 * NOTE: 이 파일은 오직 색상 값만 포함. 다른 모듈 import 절대 금지.
 */

const Colors = {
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
  successBg:    "rgba(39, 174, 96, 0.08)",
  caution:      "#e67e22",
  info:      "#4285F4",

  // ── Glass ─────────────────────────────────────────────────────
  glassWhite:  "rgba(255,255,255,0.72)",
  glassSheet:  "rgba(255,255,255,0.78)",   // ★ v0.2 글래스 카드 배경
  glassBorder: "rgba(199,166,91,0.25)",
  glassDark:   "rgba(13,24,41,0.72)",

  // ── Misc ──────────────────────────────────────────────────────
  bgCardAlt:   "#1A2D4A",
  textOnGold:  "#1F3556",
  overlay:     "rgba(0,0,0,0.65)",
  dangerBorder:"rgba(194,84,80,0.6)",
  dangerBg:    "rgba(194,84,80,0.08)",

  // ── v0.2 시멘틱 별칭 ─────────────────────────────────────────
  fg2:         "#9CA3AF",  // divider/placeholder (= ink400)

  // ── 순수 흰색 (시안 카드 배경) ───────────────────────────────
  white: "#FFFFFF",

  // ── 아바타 팔레트 (추모록 메시지) ────────────────────────────
  lavender500: "#A68EC7",
  sage500:     "#8BA888",
  rose500:     "#C9A0A0",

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

module.exports = Colors;
