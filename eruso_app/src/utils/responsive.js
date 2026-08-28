/**
 * src/utils/responsive.js
 * 반응형 스케일 유틸 — Pixel 5 (393×851) 기준
 *
 * 사용법:
 *   import { wp, hp, fp, isSmallDevice, isTablet } from '../utils/responsive';
 *
 *   const S = StyleSheet.create({
 *     card:  { padding: wp(16), borderRadius: wp(14) },
 *     title: { fontSize: fp(22) },
 *     hero:  { height: hp(220) },
 *   });
 */
import { Dimensions, PixelRatio, Platform, StatusBar } from "react-native";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

const BASE_WIDTH  = 393; // Pixel 5
const BASE_HEIGHT = 851;

/** 가로 기준 스케일 — 레이아웃 width/padding/margin/borderRadius */
const wp = (size) =>
  PixelRatio.roundToNearestPixel((SCREEN_W / BASE_WIDTH) * size);

/** 세로 기준 스케일 — hero 이미지 높이, 카드 세로 크기 */
const hp = (size) =>
  PixelRatio.roundToNearestPixel((SCREEN_H / BASE_HEIGHT) * size);

/**
 * 폰트 스케일 — 최대 1.3× cap 적용 (큰 폰에서 폰트 과도 확대 방지)
 * iOS 시스템 다이나믹 폰트 반영 포함
 */
const fp = (size) => {
  const scale = Math.min(SCREEN_W / BASE_WIDTH, 1.3);
  return PixelRatio.roundToNearestPixel(size * scale);
};

/* ── 기종 분류 ────────────────────────────────────────────────────── */
/** 좁은 폰 — iPhone SE 1세대(320), Fold 외부(280) 등 */
const isSmallDevice   = SCREEN_W < 360;
/** 큰 폰 — S24 Ultra(412) 등 */
const isLargeDevice   = SCREEN_W >= 410;
/** 태블릿 — iPad(768) 등 */
const isTablet        = SCREEN_W >= 600;
/** 폴드 펼침 — Z Fold 가로(717+), 세로 짧음 */
const isFoldUnfolded  = SCREEN_W >= 700 && SCREEN_H < 900;

/** 기종 범주 문자열 (디버그용) */
const deviceClass = isTablet
  ? "tablet"
  : isFoldUnfolded
  ? "fold-open"
  : isSmallDevice
  ? "small"
  : isLargeDevice
  ? "large"
  : "normal";

/* ── 안전 패딩 ────────────────────────────────────────────────────── */
/** 홈 제스처바 영역 — SafeAreaInsets 미사용 시 수동 fallback (One UI / iOS) */
const safeBottom = Platform.select({ ios: 34, android: 20, default: 0 });
/** 상태바 + 노치 영역 fallback (Galaxy 제스처바·노치 대응) */
const safeTop = Platform.select({
  ios: 54,
  android: (StatusBar?.currentHeight != null ? StatusBar.currentHeight + 8 : 36),
  default: 0,
});

// ── CommonJS 호환 export (Hermes inlineRequires 대응) ─────────────
// StyleSheet.create() 내에서는 아래 미리 계산된 값을 사용할 것
// import _R from "../utils/responsive"; const R = _R;
// StyleSheet: { height: R.btn }  ← OK (숫자 참조)
// StyleSheet: { height: wp(52) } ← ❌ (lazy eval 크래시)

module.exports = {
  wp, hp, fp,
  isSmallDevice, isLargeDevice, isTablet, isFoldUnfolded,
  deviceClass, safeBottom, safeTop,
  SCREEN_W, SCREEN_H,
};
