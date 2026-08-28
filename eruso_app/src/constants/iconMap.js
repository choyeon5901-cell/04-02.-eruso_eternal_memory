/**
 * src/constants/iconMap.js
 * Phosphor (웹) → Ionicons outline (앱) 매핑 테이블
 *
 * 사용법:
 *   import { Ionicons } from "@expo/vector-icons";
 *   import { ICONS, tabIcons } from "../constants/iconMap";
 *   <Ionicons name={ICONS.home} size={22} color={Colors.gold600} />
 *
 * 규칙:
 *   - 컴포넌트에서 문자열 직접 사용 금지 → 반드시 ICONS.xxx 경유
 *   - 골드 활성 색상은 Colors.gold600 토큰으로만
 */

export const ICONS = {
  // 탭바 6탭
  home:         "home-outline",
  calendar:     "calendar-outline",
  person:       "person-outline",          // 고인정보
  book:         "book-outline",            // 추모록
  images:       "images-outline",          // 사진첩
  settings:     "settings-outline",

  // 공통 UI
  arrowBack:    "arrow-back-outline",
  arrowForward: "chevron-forward-outline",
  arrowLeft:    "chevron-back-outline",
  arrowRight:   "chevron-forward-outline",
  close:        "close-outline",
  share:        "share-social-outline",
  menu:         "menu-outline",
  bell:         "notifications-outline",
  add:          "add-circle-outline",
  trash:        "trash-outline",
  pencil:       "create-outline",
  link:         "link-outline",
  mail:         "mail-outline",
  lock:         "lock-closed-outline",
  check:        "checkmark-circle-outline",
  info:         "information-circle-outline",
  heartOutline: "heart-outline",
  heartFill:    "heart",
  fire:         "flame-outline",            // Phosphor Fire (촛불 대체)
  flower:       "flower-outline",
  leaf:         "leaf-outline",
  camera:       "camera-outline",
  image:        "image-outline",
  globe:        "globe-outline",
  sparkle:      "sparkles-outline",
  chatBubble:   "chatbubble-outline",
  star:         "star-outline",
  clock:        "time-outline",
  clock:        "time-outline",
  download:     "download-outline",
  upload:       "cloud-upload-outline",
  mapPin:       "location-outline",
  eye:          "eye-outline",
  eyeOff:       "eye-off-outline",
  play:         "play-circle-outline",
  pause:        "pause-circle-outline",
  search:       "search-outline",
  filter:       "filter-outline",
  user:         "person-circle-outline",
  users:        "people-outline",
  crown:        "ribbon-outline",           // 프리미엄
  gift:         "gift-outline",
  send:         "send-outline",
  videocam:     "videocam-outline",
  videoRemove:  "videocam-off-outline",
  chevronRight: "chevron-forward-outline",   // CyberMemorialScreen 카드 화살표
  monument:     "business-outline",          // 사이버추모관 탭 아이콘
};

/**
 * 탭 아이콘 맵 — AppNavigator MainTabs (4탭: 홈 / 앨범 / 커뮤니티 / 내 정보)
 * MemorialDetail 세그먼트는 화면 내부 상수 사용 (6탭 MEMORIAL_TABS 폐기)
 */
