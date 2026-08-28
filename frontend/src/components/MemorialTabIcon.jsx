import {
  BookOpen,
  Calendar,
  ChatText,
  DeviceMobile,
  FilmStrip,
  Gear,
  Image,
  Images,
  ListDashes,
  MapPin,
  MusicNotes,
  Palette,
  Robot,
  Sparkle,
  User,
  VideoCamera,
} from "@phosphor-icons/react";

export const TAB_ICON_COLOR = "#304D73";
export const TAB_ICON_COLOR_MUTED = "#94a3b8";
export const TAB_ICON_SIZE = 22;

export const MEMORIAL_TAB_ICONS = {
  home: BookOpen,
  manage: Gear,
  schedule: Calendar,
  message: ChatText,
  guide: Sparkle,
  photo: Images,
  bg_video: VideoCamera,
  funeral_notice: BookOpen,
  template: Palette,
  service: MapPin,
  pack: Robot,
  video: FilmStrip,
  render: Image,
  avatar: User,
  lists: ListDashes,
  guestbook: BookOpen,
  bgm: MusicNotes,
  qr: DeviceMobile,
  card: Image,
};

export const ADMIN_FEATURE_CARDS = [
  { id: "manage", label: "추모관 설정", desc: "추모관 정보 및 설정을 관리합니다." },
  { id: "message", label: "추모 메시지", desc: "방문자 추모 메시지를 확인합니다." },
  { id: "guide", label: "기억 안내", desc: "등록된 기억으로만 답하는 안내 대화입니다." },
  { id: "photo", label: "사진갤러리", desc: "추모관 사진갤러리에 사진을 등록·관리합니다." },
  { id: "schedule", label: "추모 일정", desc: "추모 일정과 기일을 설정합니다." },
  { id: "service", label: "위치/안내", desc: "봉안당 위치와 시설 안내를 설정합니다." },
  { id: "pack", label: "AI 추모패키지", desc: "준비 중 — 곧 제공됩니다.", comingSoon: true },
  { id: "video", label: "AI 영상", desc: "준비 중 — 곧 제공됩니다.", comingSoon: true },
  { id: "render", label: "AI 복원", desc: "사진·음성·상황 → 이미지 생성 → 아바타 영상" },
  { id: "avatar", label: "추모 아바타", desc: "준비 중 — 곧 제공됩니다.", comingSoon: true },
  { id: "template", label: "템플릿", desc: "추모관 디자인 템플릿을 변경합니다." },
  { id: "lists", label: "전체 목록", desc: "모든 콘텐츠 목록을 확인합니다." },
];

export const LOCKED_TAB_CARDS = [
  { tab_id: "message", label: "추모 메시지" },
  { tab_id: "photo", label: "사진갤러리" },
  { tab_id: "schedule", label: "추모 일정" },
  { tab_id: "guestbook", label: "방명록" },
  { tab_id: "service", label: "위치/안내" },
  { tab_id: "pack", label: "AI 추모패키지" },
  { tab_id: "video", label: "AI 영상" },
  { tab_id: "render", label: "AI 복원" },
  { tab_id: "avatar", label: "추모 아바타" },
];

export const COMING_SOON_FEATURE_IDS = new Set(["pack", "video", "avatar"]);

export const PACK_PLACEHOLDER_CARDS = [
  { tabId: "card", label: "Card", desc: "AI 카드뉴스 PNG 생성", color: "var(--eruso-ink-900)" },
  { tabId: "bgm", label: "BGM", desc: "30초 추모 연주곡 기획", color: "var(--eruso-success)" },
  { tabId: "qr", label: "QR", desc: "모바일 앨범 공유 링크", color: "var(--eruso-lavender-500)" },
];

export default function MemorialTabIcon({
  tabId,
  size = TAB_ICON_SIZE,
  weight = "regular",
  color,
  muted = false,
  style,
  className,
}) {
  const Icon = MEMORIAL_TAB_ICONS[tabId];
  if (!Icon) return null;
  const resolvedColor = color || (muted ? TAB_ICON_COLOR_MUTED : TAB_ICON_COLOR);
  return (
    <Icon
      size={size}
      weight={weight}
      color={resolvedColor}
      style={style}
      className={className}
      aria-hidden
    />
  );
}
