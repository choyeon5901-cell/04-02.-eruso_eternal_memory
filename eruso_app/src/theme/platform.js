/**
 * src/theme/platform.js
 * Android One UI / iOS HIG 플랫폼 적응 토큰
 *
 * Hermes 안전: Platform.select만 사용, 다른 모듈 순환참조 없음
 */
import { Platform, StatusBar } from "react-native";

const isIOS = Platform.OS === "ios";

/** One UI: 넉넉한 라운드 / iOS: 연속 코너에 가까운 중간 라운드 */
export const PlatformRadius = {
  button: 2,
  buttonSm: 2,
  input: 2,
  card: 2,
  sheet: 2,
  chip: 2,
};

/** 터치 타겟 — One UI 48dp / iOS 44pt */
export const PlatformTouch = {
  minHeight: isIOS ? 44 : 48,
  buttonHeight: isIOS ? 50 : 52,
  buttonHeightLg: isIOS ? 52 : 56,
  hitSlop: { top: 8, bottom: 8, left: 8, right: 8 },
};

/** 탭바 — 제스처바/홈 인디케이터 반영 · 고령층 터치 여유 */
export const PlatformTabBar = {
  baseHeight: isIOS ? 54 : 60,
  labelSize: isIOS ? 11 : 12,
  iconSize: isIOS ? 26 : 24,
  /** paddingBottom은 inset과 합산 (AppNavigator에서 계산) */
  paddingTop: isIOS ? 6 : 8,
  /** SafeAreaProvider 없을 때 fallback */
  safeBottomFallback: isIOS ? 34 : 20,
};

/** 상단 세이프 패딩 fallback */
export const PlatformSafe = {
  top: isIOS
    ? 54
    : (StatusBar.currentHeight != null ? StatusBar.currentHeight + 8 : 36),
  bottom: isIOS ? 34 : 20,
};

/** 프레스 피드백 */
export const PlatformPress = {
  /** Pressable scale 목표값 */
  scale: isIOS ? 0.97 : 0.96,
  /** Android ripple (One UI 느낌의 soft overlay) */
  ripple: isIOS ? undefined : { color: "rgba(31,53,86,0.12)", borderless: false },
  /** 레거시 TouchableOpacity fallback */
  activeOpacity: isIOS ? 0.72 : 0.88,
};

/** 타이포 — 시스템 폰트 스택 힌트 (미설정 시 OS 기본) */
export const PlatformType = {
  /** Android One UI는 약간 더 두껍게, iOS는 Semibold */
  buttonWeight: isIOS ? "600" : "700",
  labelWeight: isIOS ? "500" : "600",
  letterSpacing: isIOS ? -0.2 : 0.1,
};

export default {
  Radius: PlatformRadius,
  Touch: PlatformTouch,
  TabBar: PlatformTabBar,
  Safe: PlatformSafe,
  Press: PlatformPress,
  Type: PlatformType,
  isIOS,
  isAndroid: !isIOS,
};
