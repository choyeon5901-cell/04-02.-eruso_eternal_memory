import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  House, Calendar, IdentificationCard, BookOpen, Images, Gear,
  ChatText, Palette, Robot, VideoCamera, PersonArmsSpread, ListDashes,
  ArrowLeft, User, SignOut, ShareNetwork, Lock, Sparkle, Newspaper, Wrench,
  MusicNotes,
} from "@phosphor-icons/react";
import {
  analyzeMemorialText,
  deleteRestorationAsset,
  generateFaceRestoration,
  generateMemorialContent,
  generateMultimediaMemorialPack,
  generateRestorationFromAssets,
  generateRestorationModule,
  generateVoiceSynthesis,
  getRestorationAsset,
  getRestorationAssets,
  getRelatedKeywords,
  guideLocation,
  recognizeElderVoice,
  searchMemorialPlaces,
  updateRestorationAsset,
} from "../api/assistiveApi";
import {
  getRoomChangeLogs,
  getRoomSmsNotifications,
  registerRoomImageUrl,
  updateRoomWithAuthentication,
  updateVisitorMessage,
  uploadBgVideo,
  listBgVideos,
  getBgVideoStatus,
  activateBgVideo,
  deleteBgVideoTrack,
  deleteBgVideo,
  setBgHeroType as patchBgHeroType,
} from "../api/memorialRoomApi";
import {
  HERO_DESCRIPTION_MAX_LEN,
  applyHeroDescriptionInput,
  assertHeroDescriptionOk,
} from "../utils/heroDescription";
import ImageUpload from "../components/ImageUpload";
import AlbumPhotoRestorePanel from "../components/AlbumPhotoRestorePanel";
import AiRestoreWorkflowPanel from "../components/AiRestoreWorkflowPanel";
import PhotoAlbumPanel from "../components/PhotoAlbumPanel";
import API from "../api";
import InlineCemeterySearch from "../components/InlineCemeterySearch";
import { getCurrentUser, isAdmin, isFamilyMemberAccount, logoutUser, resolveHomePath } from "../auth";
import { getBackendAssetUrl, getPublicAssetUrl as configPublicAssetUrl } from "../config";
import { getMemorialTemplateOptions, getPublicTemplateHeroImage } from "../config/publicTemplates";
import IrusoLogo from "../components/eruso/IrusoLogo";
import MobileSitemapDrawer, { HamburgerButton, SITEMAP_ICON_PROPS } from "../components/MobileSitemapDrawer";
import KakaoMapView from "../KakaoMapView";
import "../App.css";
import useContentPermissions from "../hooks/useContentPermissions";
import { getPlanVideoLimit } from "../data/planCatalog";
import MemorialGuidePanel from "../components/MemorialGuidePanel";
import FuneralNoticePanel from "../components/FuneralNoticePanel";
import DetailTabShell, { DetailTabSection, detailTabFullBtnStyle } from "../components/DetailTabShell";
import GuestbookRollingMessages from "../components/GuestbookRollingMessages";
import { HelpHint } from "../components/UiFormHints";
import SiteFooterGuideRow from "../components/SiteFooterGuideRow";
import SiteLegalLinks from "../components/SiteLegalLinks";
import MemorialTabIcon, {
  PACK_PLACEHOLDER_CARDS,
} from "../components/MemorialTabIcon";
import MemorialTributeActions, { tributeCountsFromRoom } from "../components/MemorialTributeActions";
import MemorialTemplatePicker from "../components/MemorialTemplatePicker";
import { useAppConfirm } from "../components/ConfirmModal";
import DeceasedMediaUploadModal from "../components/DeceasedMediaUploadModal";
import { openInNewTab, safeWindowOpen } from "../utils/safeWindowOpen";
import { restoreAppFocus } from "../utils/restoreAppFocus";
import { memorialRoomTitle } from "../utils/memorialRoomTitle";

/* ── 네비 카드 버튼 공통 스타일 ── */
const NAV_CARD_STYLE = {
  display: "inline-flex", alignItems: "center", gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 2, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif",
  letterSpacing: "-0.01em",
  boxShadow: "0 1px 4px rgba(31,53,86,0.06)",
  whiteSpace: "nowrap",
};
const NAV_CARD_INVERTED = {
  ...NAV_CARD_STYLE,
  background: "#1F3556",
  border: "1.5px solid #1F3556",
  color: "#F7F1E6",
  boxShadow: "0 1px 4px rgba(31,53,86,0.18)",
};

const fallbackKeywords = ["사랑합니다", "감사합니다", "기억합니다", "보고 싶습니다", "가족", "웃음", "여행", "함께"];
const AI_VIDEO_ASSET_ID = 1;

const DETAIL_TAB_IDS = [
  "home",
  "manage",
  "schedule",
  "message",
  "guestbook",
  "guide",
  "photo",
  "bg_video",
  "funeral_notice",
  "template",
  "service",
  "pack",
  "video",
  "render",
  "avatar",
  "lists",
];

/* ── 마켓 공개 탭 (나머지 hide — 향후 서비스 개시 시 복구) ── */
const MARKET_VISIBLE_DETAIL_TABS = new Set([
  "home",
  "photo",
  "guestbook",
  "service",
  "render",
  "manage",
  "template",
  // "bg_video", // hide — 배경영상 메뉴
  "funeral_notice",
]);

/* ── 핸드오프 탭바 (상시 표시) — AI 복원(render)은 권한으로 동적 추가 ── */
const PRIMARY_TABS = [
  { id: "home",           label: "추모관 홈",     Icon: House },
  { id: "photo",          label: "사진갤러리",    Icon: Images },
  { id: "guestbook",      label: "방명록",        Icon: BookOpen },
  { id: "service",        label: "위치/안내",     Icon: IdentificationCard },
  { id: "manage",         label: "추모관 배경음악", Icon: MusicNotes },
  { id: "template",       label: "추모관 템플릿", Icon: Palette },
  // { id: "bg_video",       label: "배경영상",      Icon: VideoCamera }, // hide
  { id: "funeral_notice", label: "부고장",        Icon: Newspaper },
];

/** 권한으로 제어되는 AI/부가 탭 — PRIMARY_TABS 뒤에 조건부 삽입 */
const PERMISSION_TABS = [
  { id: "render", label: "AI 복원", Icon: Sparkle },
];

const DETAIL_TABS = [
  { id: "home",     label: "추모관 홈", Icon: House },
  { id: "manage",   label: "추모관 관리", Icon: Gear },
  { id: "schedule", label: "추모 일정",  Icon: Calendar },
  { id: "message",  label: "추모 메시지", Icon: ChatText },
  { id: "guide",    label: "기억 안내", Icon: Sparkle },
  { id: "photo",    label: "사진갤러리", Icon: Images },
  { id: "guestbook", label: "방명록", Icon: BookOpen },
  { id: "template",       label: "추모관 템플릿", Icon: Palette },
  { id: "service",  label: "위치/안내", Icon: IdentificationCard },
  { id: "pack",     label: "AI 추모패키지 (준비중)", Icon: Robot },
  { id: "video",    label: "AI 영상 (준비중)",   Icon: VideoCamera },
  { id: "render",   label: "AI 복원",   Icon: Sparkle },
  { id: "avatar",   label: "추모 아바타 (준비중)", Icon: PersonArmsSpread },
  { id: "lists",    label: "전체목록",   Icon: ListDashes },
];

// 탭별 화면 경로 표기
const TAB_BREADCRUMB = {
  home:     "메인화면 > 추모관 홈",
  manage:   "메인화면 > 추모관 배경음악",
  schedule: "메인화면 > 추모 일정",
  message:  "메인화면 > 추모 메시지",
  guide:    "메인화면 > 기억 안내",
  photo:    "메인화면 > 사진갤러리",
  guestbook: "메인화면 > 방명록",
  bg_video: "메인화면 > 배경영상",
  funeral_notice: "메인화면 > 부고장",
  template:       "메인화면 > 추모관 템플릿",
  service:        "메인화면 > 위치/안내",
  pack:     "메인화면 > AI 콘텐츠팩",
  video:    "메인화면 > AI 영상",
  render:   "메인화면 > AI 복원",
  avatar:   "메인화면 > 추모 아바타",
  lists:    "메인화면 > 전체목록",
};

/** 상세 탭 ID → 권한 탭 ID */
const DETAIL_TAB_TO_PERMISSION = {
  message: "message",
  photo: "photo",
  schedule: "schedule",
  guestbook: "guestbook",
  service: "service",
  pack: "pack",
  video: "video",
  render: "render",
  avatar: "avatar",
};

/** 권한 API에 없는 부가 탭 — FREE 체험에서도 개방 (수량 한도만 적용) */
const FREE_LOCKED_EXTRA_TABS = new Set();

/** AI 추모패키지 / AI 영상 / 추모 아바타 — 준비 중 */
const COMING_SOON_DETAIL_TABS = new Set(["pack", "video", "avatar"]);

function ComingSoonPanel({ title }) {
  return (
    <DetailTabShell eyebrow="COMING SOON" title={title}>
      <p style={{ margin: 0, fontSize: 14, color: "var(--eruso-ink-500)", lineHeight: 1.65, textAlign: "center", wordBreak: "keep-all" }}>
        준비 중입니다. 곧 제공될 예정입니다.
      </p>
    </DetailTabShell>
  );
}

function FeatureBlockedPanel({ title, planLabel, permissionSummary }) {
  return (
    <DetailTabShell eyebrow="PLAN LOCKED" title={`${title} 이용 제한`}>
      <div style={{ textAlign: "center" }}>
      <Lock size={40} weight="light" color="var(--eruso-ink-400)" style={{ marginBottom: 16 }} />
      <p style={{ margin: "0 0 8px", fontSize: 14, color: "var(--eruso-ink-500)", lineHeight: 1.65, wordBreak: "keep-all" }}>
        현재 요금제(<strong>{planLabel || "무료 체험"}</strong>)에서는 이 기능을 사용할 수 없습니다.
      </p>
      {permissionSummary ? (
        <p style={{ margin: "0 0 20px", fontSize: 13, color: "var(--eruso-ink-400)" }}>
          이용 가능: {permissionSummary}
        </p>
      ) : null}
      <Link
        to="/pricing"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "10px 18px",
          borderRadius: 0,
          background: "var(--eruso-navy-900,#1F3556)",
          color: "#fff",
          fontSize: 14,
          fontWeight: 700,
          textDecoration: "none",
        }}
      >
        요금제 안내 보기
      </Link>
      </div>
    </DetailTabShell>
  );
}


function getApiRootUrl() {
  const baseUrl = API?.defaults?.baseURL || "https://api.erum2026.co.kr/api";
  if (String(baseUrl).startsWith("/")) {
    if (typeof window !== "undefined" && window.location?.origin) {
      return window.location.origin;
    }
    return "";
  }
  return String(baseUrl).replace(/\/api\/?$/, "").replace(/\/$/, "");
}

function getPublicAssetUrl(assetUrl) {
  // config 공통 해석 우선 (개발 프록시·localhost 재작성 포함)
  const fromConfig = configPublicAssetUrl(assetUrl);
  if (fromConfig) return fromConfig;
  if (!assetUrl) return "";

  const raw = String(assetUrl).trim().replace(/\\/g, "/");
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;

  const normalized = raw.startsWith("/") ? raw : `/${raw}`;
  const root = getApiRootUrl();
  return root ? `${root}${normalized}` : normalized;
}

function getImageSrc(imageUrl) {
  return getPublicAssetUrl(imageUrl);
}

function getApiErrorMessage(error, fallbackMessage) {
  if (error?.response?.status === 401) {
    return "로그인이 만료되었거나 인증이 필요합니다. 다시 로그인해 주세요.";
  }
  const detail = error?.response?.data?.detail;

  if (typeof detail === "string") {
    return detail;
  }

  if (detail?.message) {
    return detail.message;
  }

  return error?.message || fallbackMessage;
}


function getAvatarSceneLabel(sceneType) {
  return {
    mountain: "산/숲",
    sea: "바다/해변",
    indoor: "실내/추모관",
  }[sceneType] || "실내/추모관";
}

function getAvatarWindLabel(windLevel) {
  return {
    none: "바람 없음",
    light: "약하게",
    gentle: "자연스럽게",
    medium: "조금 더 강하게",
    strong: "강하게",
  }[windLevel] || "약하게";
}

function buildAvatarSituationPayload(sceneType, windLevel, situation) {
  const sceneLabel = getAvatarSceneLabel(sceneType);
  const windLabel = getAvatarWindLabel(windLevel);
  return [
    `[scene_type:${sceneType}]`,
    `[wind_level:${windLevel}]`,
    `장면: ${sceneLabel}`,
    `머리카락/옷깃 바람감: ${windLabel}`,
    situation || "가족에게 차분히 안부를 전하는 추모 영상",
  ].join("\n");
}

function MemorialDetail() {
  const _navDet = useNavigate();
  const [askConfirm, confirmModal] = useAppConfirm();

  const { id } = useParams();
  // 콘텐츠 탭 권한 훅 (관리자가 활성화한 탭만 표시)
  const { isEnabled: isTabEnabled, permissionTabs, permissionMeta, invalidate: invalidatePermCache } = useContentPermissions(id);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDetailTab = searchParams.get("tab");
  const initialDetailTab = DETAIL_TAB_IDS.includes(requestedDetailTab) ? requestedDetailTab : "home";
  // URL에 tab 파라미터 없으면 ?tab=home으로 replace 보정
  useEffect(() => {
    if (!searchParams.get("tab")) {
      const p = new URLSearchParams(searchParams);
      p.set("tab", "home");
      setSearchParams(p, { replace: true });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentUser =
    (() => {
      const admin = getCurrentUser({ context: "admin", allowAdminFallback: false });
      if (admin && isAdmin(admin)) return admin;
      return getCurrentUser({ context: "user" }) || getCurrentUser();
    })();
  const currentUserId = currentUser?.id || currentUser?.user_id || null;
  const currentUserRole = currentUser && isAdmin(currentUser) ? "admin" : "user";
  const fromAdminConsole =
    searchParams.get("from") === "admin" ||
    (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "admin");
  const isAdminEditor = Boolean(currentUser && isAdmin(currentUser));
  const appHomePath = resolveHomePath({ adminContext: isAdminEditor || fromAdminConsole });
  const handleNavBack = useCallback(() => {
    // 관리자 콘솔에서 연 편집(특히 새 창)은 history(-1)가 사용자 홈으로 샐 수 있음
    if (isAdminEditor || fromAdminConsole) {
      _navDet(appHomePath);
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      _navDet(-1);
      return;
    }
    _navDet(appHomePath);
  }, [_navDet, appHomePath, fromAdminConsole, isAdminEditor]);
  const handleNavHome = useCallback(() => {
    _navDet(appHomePath);
  }, [_navDet, appHomePath]);
  const handleNavLogout = useCallback(() => {
    logoutUser();
    _navDet(isAdminEditor || fromAdminConsole ? "/admin-login" : "/login", { replace: true });
  }, [_navDet, fromAdminConsole, isAdminEditor]);

  const ownerPlanCode = permissionMeta?.planCode || "FREE";

  // SHARE=2 / ETERNAL=3 — 권한 메타 로드 후 한도 보정 (API 실패·지연 대비)
  useEffect(() => {
    const planLimit = getPlanVideoLimit(ownerPlanCode);
    setBgVideoLimit((prev) => Math.max(Number(prev) || 1, planLimit));
  }, [ownerPlanCode]);

  // FREE 체험·ETERNAL: 전 기능 개방 (수량 한도만 usage gate / 영속은 한도 무제한)
  const canUseContentTab = useCallback((detailTabId) => {
    if (detailTabId === "home" || detailTabId === "manage") return true;
    if (ownerPlanCode === "FREE" || ownerPlanCode === "ETERNAL") return true;
    const permId = DETAIL_TAB_TO_PERMISSION[detailTabId];
    if (permId) return isTabEnabled(permId);
    if (FREE_LOCKED_EXTRA_TABS.has(detailTabId)) {
      return false;
    }
    return true;
  }, [isTabEnabled, ownerPlanCode]);

  const isContentTabLocked = useCallback((detailTabId) => {
    if (detailTabId === "home" || detailTabId === "manage") return false;
    if (ownerPlanCode === "FREE" || ownerPlanCode === "ETERNAL") return false;
    const permId = DETAIL_TAB_TO_PERMISSION[detailTabId];
    if (permId) return !isTabEnabled(permId);
    if (FREE_LOCKED_EXTRA_TABS.has(detailTabId)) {
      return true;
    }
    return false;
  }, [isTabEnabled, ownerPlanCode]);
  // 기존 권한 탭(render = AI 복원)에 새 사진 복원 서비스 연결
  const canUseAiRestore = canUseContentTab("render");

  // 다른 탭/페이지에서 권한 저장 후 돌아올 때 재조회
  useEffect(() => {
    const onFocus = () => {
      invalidatePermCache?.();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [invalidatePermCache]);
  const recognitionRef = useRef(null);
  const detailNavRef = useRef(null);
  const detailTrackRef = useRef(null);
  const detailTabDragRef = useRef({ isDown: false, startX: 0, startXValue: 0 });
  const detailRollFrameRef = useRef(null);   // 관성 애니메이션 rAF ID
  const detailRollXRef    = useRef(0);       // 탭 transform 오프셋
  const [isDetailTabDragging, setIsDetailTabDragging] = useState(false);
  const [activeDetailTab, setActiveDetailTab] = useState(initialDetailTab);
  const [room, setRoom] = useState(null);
  const roomRef = useRef(null);
  roomRef.current = room;
  const [tributeCounts, setTributeCounts] = useState({ candle: 0, incense: 0, flower: 0 });

  const canEditMemorial = Boolean(
    currentUserId && room && (
      isAdmin(currentUser) ||
      Number(room.owner_user_id) === Number(currentUserId)
    )
  );
  const familyMemberSession = isFamilyMemberAccount(currentUser);
  const canManagePhotos = Boolean(canEditMemorial || familyMemberSession);

  // 가족은 공개 추모관 화면(+가족 도구)으로만 이용 — 관리 탭(AI/위치/배경영상 등) 진입 차단
  useEffect(() => {
    if (!familyMemberSession || !id) return;
    if (canEditMemorial) return;
    _navDet(`/memorial/${id}/view`, { replace: true });
  }, [familyMemberSession, canEditMemorial, id, _navDet]);

  // 배경음악(manage) 탭: 소유자·관리자에게 복구 표시 / 마켓 비공개 탭 hide
  const visiblePrimaryTabs = useMemo(() => {
    const tabs = [...PRIMARY_TABS];
    const photoIdx = tabs.findIndex((t) => t.id === "photo");
    const insertAt = photoIdx >= 0 ? photoIdx + 1 : tabs.length;
    PERMISSION_TABS.forEach((t) => {
      if (!tabs.some((x) => x.id === t.id)) {
        tabs.splice(insertAt, 0, t);
      }
    });
    return tabs.filter((t) => {
      if (!MARKET_VISIBLE_DETAIL_TABS.has(t.id)) return false;
      if ((t.id === "manage" || t.id === "template") && !canEditMemorial) return false;
      return true;
    });
  }, [canEditMemorial]);

  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [featureError, setFeatureError] = useState("");
  const [changeLogs, setChangeLogs] = useState([]);
  const [smsNotifications, setSmsNotifications] = useState([]);
  const [restorationAssets, setRestorationAssets] = useState([]);
  const [aiVideoAsset, setAiVideoAsset] = useState(null);
  const [aiVideoLoading, setAiVideoLoading] = useState(false);
  const [aiVideoWorking, setAiVideoWorking] = useState(false);
  const [aiVideoError, setAiVideoError] = useState("");

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDeceasedName, setEditDeceasedName] = useState("");
  const [editDeceasedBirth, setEditDeceasedBirth] = useState("");
  const [editDeceasedDeath, setEditDeceasedDeath] = useState("");
  const [editMemorialName, setEditMemorialName] = useState("");
  const [editMiddleDescription, setEditMiddleDescription] = useState("");
  const [infoSaving, setInfoSaving] = useState(false);
  const [showMemorialEdit, setShowMemorialEdit] = useState(false);
  const [actorUserId, setActorUserId] = useState(currentUserId ? String(currentUserId) : "");
  const [actorVerificationMethod, setActorVerificationMethod] = useState("sms");
  const [actorVerificationCode, setActorVerificationCode] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationConfirmed, setVerificationConfirmed] = useState(false);
  const isVerificationComplete = verificationSent && verificationConfirmed;

  const [visitorMessage, setVisitorMessage] = useState("가족들이 사랑과 감사의 마음을 전합니다.");
  const [speechRate, setSpeechRate] = useState("slow");
  const [isListening, setIsListening] = useState(false);
  const [micHelp, setMicHelp] = useState("");
  const [relatedKeywords, setRelatedKeywords] = useState(fallbackKeywords);
  const [voiceResult, setVoiceResult] = useState(null);
  const [nlpResult, setNlpResult] = useState(null);

  const [placeKeyword, setPlaceKeyword] = useState("호국원");
  const [placeCategory, setPlaceCategory] = useState("all");
  const [placeResults, setPlaceResults] = useState([]);
  const [placeName, setPlaceName] = useState("국립서울현충원");
  const [address, setAddress] = useState("서울특별시 동작구 현충로 210");
  const [transportMode, setTransportMode] = useState("public");
  const [locationResult, setLocationResult] = useState(null);

  const [imageUrl, setImageUrl] = useState("");
  const [galleryPhotos, setGalleryPhotos] = useState([]); // 앱 업로드 사진첩 (memorial_photos)
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [memories, setMemories] = useState("가족 여행 사진과 함께 나눈 따뜻한 식사 시간");
  const [tone, setTone] = useState("warm");
  const [contentType, setContentType] = useState("message");
  const [contentResult, setContentResult] = useState(null);
  const [contentPackMood, setContentPackMood] = useState("warm");
  const [contentPackPhotos, setContentPackPhotos] = useState([]);
  const [contentPackPhotoPreviews, setContentPackPhotoPreviews] = useState([]);
  const [contentPackResult, setContentPackResult] = useState(null);
  const [contentPackWorking, setContentPackWorking] = useState(false);
  const [contentPackMessage, setContentPackMessage] = useState("");
  const [musicgenWorking, setMusicgenWorking] = useState(false);
  const [musicgenResult, setMusicgenResult] = useState(null);

  // ── 배경 유형 (image | video) ──
  const [bgHeroType, setBgHeroType] = useState("image");
  const [bgHeroWorking, setBgHeroWorking] = useState(false);
  const [bgHeroMessage, setBgHeroMessage] = useState("");
  const [bgVideoWorking, setBgVideoWorking] = useState(false);
  const [bgVideoMessage, setBgVideoMessage] = useState("");
  const [bgVideoTracks, setBgVideoTracks] = useState([]);
  const [bgVideoLimit, setBgVideoLimit] = useState(1);
  const [bgVideoUsed, setBgVideoUsed] = useState(0);
  const bgVideoInputRef = useRef(null);
  const bgVideoPollRef = useRef(null);
  const [navMenuOpen, setNavMenuOpen] = useState(false);

  // 추모관 재진입/방 변경 시 햄버거 메뉴 상태 초기화 + 구버전 portal 잔여 딤 제거
  useEffect(() => {
    setNavMenuOpen(false);
    if (typeof document !== "undefined") {
      document.querySelectorAll("body > .mobile-sitemap-drawer").forEach((el) => {
        try { el.remove(); } catch (_) { /* ignore */ }
      });
    }
  }, [id]);

  // ── BGM (배경음악) ──
  const [bgmFile, setBgmFile] = useState(null);
  const [bgmTitle, setBgmTitle] = useState("");
  const [bgmAutoplay, setBgmAutoplay] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(40);
  const [bgmWorking, setBgmWorking] = useState(false);
  const [showDeceasedMediaModal, setShowDeceasedMediaModal] = useState(false);
  const [bgmMessage, setBgmMessage] = useState("");
  const [bgmTracks, setBgmTracks] = useState([]);
  const [bgmPlaybackMode, setBgmPlaybackMode] = useState("sequential");
  const [bgmSelectedTrackId, setBgmSelectedTrackId] = useState(null);
  const [bgmMusicLocked, setBgmMusicLocked] = useState(false);
  const [bgmMessageTone, setBgmMessageTone] = useState("info"); // ok | error | info
  // ── AI 렌더 전용 상태 ──
  const [renderPhotoCount, setRenderPhotoCount] = useState(0);
  const [renderConsent, setRenderConsent] = useState(false);
  const [renderResult, setRenderResult] = useState(null);
  const [faceRestorationResult, setFaceRestorationResult] = useState(null);
  const [voiceSynthesisResult, setVoiceSynthesisResult] = useState(null);
  const [renderMessage, setRenderMessage] = useState("");
  const [renderWorking, setRenderWorking] = useState(false);
  const [renderPhotos, setRenderPhotos] = useState([]);
  const [renderPhotoPreviews, setRenderPhotoPreviews] = useState([]);
  const [renderConcept, setRenderConcept] = useState("따뜻한 가족 앨범 느낌으로, 생전의 자연스러운 미소와 차분한 분위기를 살려 주세요.");

  // ── 추모 아바타 전용 상태 ──
  const [avatarPhotoCount, setAvatarPhotoCount] = useState(0);
  const [avatarVoiceSampleSeconds, setAvatarVoiceSampleSeconds] = useState(0);
  const [avatarConsent, setAvatarConsent] = useState(false);
  const [avatarResultState, setAvatarResultState] = useState(null);
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarWorking, setAvatarWorking] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarProgressText, setAvatarProgressText] = useState("");
  // 여기에 추가
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [avatarVideoUrl, setAvatarVideoUrl] = useState(null);
  const [avatarPhotos, setAvatarPhotos] = useState([]);
  const [avatarAudio, setAvatarAudio] = useState(null);
  const [avatarPhotoPreviews, setAvatarPhotoPreviews] = useState([]);
  const [avatarSituation, setAvatarSituation] = useState("가족에게 오랜만에 안부를 전하는 차분한 추모 인사");
  const [avatarSceneType, setAvatarSceneType] = useState("indoor");
  const [avatarWindLevel, setAvatarWindLevel] = useState("light");
  const [avatarScriptText, setAvatarScriptText] = useState("");

  // ── 하위호환 alias (기존 코드가 restoration* 이름 사용) ──
  const restorationPhotoCount = activeDetailTab === "avatar" ? avatarPhotoCount : renderPhotoCount;
  const setRestorationPhotoCount = activeDetailTab === "avatar" ? setAvatarPhotoCount : setRenderPhotoCount;
  const voiceSampleSeconds = avatarVoiceSampleSeconds;
  const setVoiceSampleSeconds = setAvatarVoiceSampleSeconds;
  const restorationConsent = activeDetailTab === "avatar" ? avatarConsent : renderConsent;
  const setRestorationConsent = activeDetailTab === "avatar" ? setAvatarConsent : setRenderConsent;
  const restorationResult = activeDetailTab === "avatar" ? avatarResultState : renderResult;
  const setRestorationResult = activeDetailTab === "avatar" ? setAvatarResultState : setRenderResult;
  const restorationMessage = activeDetailTab === "avatar" ? avatarMessage : renderMessage;
  const setRestorationMessage = activeDetailTab === "avatar" ? setAvatarMessage : setRenderMessage;
  const restorationWorking = activeDetailTab === "avatar" ? avatarWorking : renderWorking;
  const setRestorationWorking = activeDetailTab === "avatar" ? setAvatarWorking : setRenderWorking;
  const restorationPhotos = activeDetailTab === "avatar" ? avatarPhotos : renderPhotos;
  const setRestorationPhotos = activeDetailTab === "avatar" ? setAvatarPhotos : setRenderPhotos;
  const restorationAudio = avatarAudio;
  const setRestorationAudio = setAvatarAudio;
  const restorationPhotoPreviews = activeDetailTab === "avatar" ? avatarPhotoPreviews : renderPhotoPreviews;
  const setRestorationPhotoPreviews = activeDetailTab === "avatar" ? setAvatarPhotoPreviews : setRenderPhotoPreviews;
  const restorationConcept = renderConcept;
  const setRestorationConcept = setRenderConcept;

  const fetchData = useCallback(async (opts = {}) => {
    // soft: 사진 등록 등 백그라운드 갱신 — 전체 로딩 화면으로 덮지 않음
    const soft = opts?.soft === true && !!roomRef.current;
    if (!soft) setLoading(true);
    try {
      // ── 핵심: room 먼저 단독 조회 (실패 시 즉시 중단) ──
      const roomRes = await API.get(`/memorial-rooms/${id}`);
      setRoom(roomRes.data);
      setTributeCounts(tributeCountsFromRoom(roomRes.data));
      setEditTitle(roomRes.data.title || "");
      setEditDescription(roomRes.data.description || "");
      setEditDeceasedName(roomRes.data.deceased_name || "");
      setEditDeceasedBirth(roomRes.data.deceased_birth_date || "");
      setEditDeceasedDeath(roomRes.data.deceased_death_date || "");
      setEditMemorialName(roomRes.data.memorial_name || "");
      setEditMiddleDescription(roomRes.data.middle_description || "");
      setBgHeroType(roomRes.data.bg_hero_type || "image");
      // 배경영상 멀티 슬롯 — room 응답에 포함되면 즉시 반영 (별도 API 실패해도 한도 표시)
      if (Array.isArray(roomRes.data.bg_videos)) {
        setBgVideoTracks(roomRes.data.bg_videos);
      }
      if (roomRes.data.bg_video_limit != null) {
        setBgVideoLimit(Number(roomRes.data.bg_video_limit) || 1);
      }
      if (roomRes.data.bg_video_used != null) {
        setBgVideoUsed(Number(roomRes.data.bg_video_used) || 0);
      }
      setVisitorMessage(roomRes.data.visitor_message || "가족들이 사랑과 감사의 마음을 전합니다.");
      setBgmTitle(roomRes.data.bgm_title || "");
      setBgmAutoplay(roomRes.data.bgm_autoplay !== false);
      {
        const v = Number(roomRes.data.bgm_volume);
        setBgmVolume(Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 40);
      }
      setBgmTracks(Array.isArray(roomRes.data.bgm_tracks) ? roomRes.data.bgm_tracks : []);
      setBgmPlaybackMode(roomRes.data.bgm_playback_mode || "sequential");
      setBgmSelectedTrackId(roomRes.data.bgm_selected_track_id || null);
      setBgmMusicLocked(false);
      // 배경영상 멀티 슬롯은 별도 API — fire-and-forget (room 필드 보완)
      listBgVideos(id).then((res) => {
        const data = res.data || {};
        setBgVideoTracks(Array.isArray(data.items) ? data.items : []);
        const apiLimit = Number(data.limit) || 0;
        // ownerPlanCode는 클로저 시점 값 — 최소 SHARE=2 등은 room.bg_video_limit / 권한 메타로 보정
        setBgVideoLimit((prev) => Math.max(apiLimit, prev || 1, Number(roomRes.data.bg_video_limit) || 0) || 1);
        setBgVideoUsed(Number(data.used) || 0);
      }).catch(() => {});
    } catch (err) {
      console.error("추모공간 조회 오류:", err);
      setFeatureError("추모공간 정보를 불러오지 못했습니다.");
      if (!soft) setLoading(false);
      return;
    }

    // ── 부가 데이터: 실패해도 room 표시는 유지 ──
    const safeGet = async (fn) => { try { return await fn(); } catch { return { data: [] }; } };
    const [logsRes, smsRes, restorationRes, photosRes] = await Promise.all([
      safeGet(() => getRoomChangeLogs(id)),
      safeGet(() => getRoomSmsNotifications(id)),
      safeGet(() => currentUserId
        ? getRestorationAssets({ room_id: id, current_user_id: currentUserId, current_user_role: currentUserRole })
        : Promise.resolve({ data: [] })
      ),
      // 앱 업로드 사진첩 (memorial_photos 테이블) — 웹·앱 동기화
      safeGet(() => API.get(`/memorial-rooms/${id}/photos`)),
    ]);
    setChangeLogs(logsRes.data || []);
    setSmsNotifications(smsRes.data || []);
    setRestorationAssets(restorationRes.data || []);
    setGalleryPhotos(Array.isArray(photosRes.data) ? photosRes.data : []);
    if (!soft) setLoading(false);
  }, [id, currentUserId, currentUserRole]);

  const fetchAiVideoAsset = useCallback(async () => {
    try {
      setAiVideoLoading(true);
      setAiVideoError("");

      // room 기반 asset 조회 (없으면 자동 생성)
      const res = await API.get(`/assistive/ai-video-assets/by-room/${id}`, {
        params: {
          current_user_id: currentUserId,
          current_user_role: currentUserRole,
        },
      });

      const rawData = res.data;
      // 응답이 {asset: {...}} 구조이면 asset 추출
      const assetData = rawData?.asset ?? rawData ?? null;
      setAiVideoAsset(assetData);
    } catch (error) {
      // 404: asset 없음 (처음 접근) - 정상 상태
      if (error?.response?.status === 404) {
        setAiVideoAsset(null);
      } else {
        console.error("AI 영상 조회 실패:", error);
        setAiVideoError(getApiErrorMessage(error, "AI 영상 정보를 불러오지 못했습니다."));
      }
    } finally {
      setAiVideoLoading(false);
    }
  }, [id, currentUserId, currentUserRole]);

  const handleGenerateAiVideo = useCallback(async () => {
    try {
      setAiVideoWorking(true);
      setAiVideoError("");

      // asset 없으면 먼저 생성
      let assetId = aiVideoAsset?.id;
      if (!assetId) {
        const createRes = await API.post(`/assistive/ai-video-assets/create-for-room`, null, {
          params: {
            room_id: id,
            current_user_id: currentUserId,
            current_user_role: currentUserRole,
          },
        });
        assetId = createRes.data?.asset?.id || createRes.data?.id;
        if (!assetId) throw new Error("AI 영상 자산 생성 실패");
        setAiVideoAsset(createRes.data?.asset || createRes.data);
      }
      const res = await API.post(`/assistive/ai-video-assets/${assetId}/generate`, null, {
        params: {
          current_user_id: currentUserId,
          current_user_role: currentUserRole,
        },
      });

      setAiVideoAsset(res.data?.asset || res.data);
      // 완료 시 UI에 자동 반영 (alert 제거)
    } catch (error) {
      console.error("AI 영상 생성 실패:", error);
      setAiVideoError(getApiErrorMessage(error, "AI 추모 영상 생성에 실패했습니다."));
    } finally {
      setAiVideoWorking(false);
    }
  }, [aiVideoAsset?.id, currentUserId]);

  useEffect(() => {
    if (room?.id) {
      fetchAiVideoAsset();
    }
  }, [room?.id, fetchAiVideoAsset]);

  useEffect(() => {
    fetchData();
    setActorVerificationCode("");
    setVerificationSent(false);
    setVerificationConfirmed(false);
  }, [fetchData]);

  useEffect(() => {
    setActorUserId(currentUserId ? String(currentUserId) : "");
  }, [currentUserId]);

  useEffect(() => {
    const tabFromUrl = searchParams.get("tab");

    if (DETAIL_TAB_IDS.includes(tabFromUrl) && tabFromUrl !== activeDetailTab) {
      if (MARKET_VISIBLE_DETAIL_TABS.has(tabFromUrl)) {
        setActiveDetailTab(tabFromUrl);
      } else {
        setActiveDetailTab("home");
      }
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // 숨김 탭이 활성 상태면 홈으로
  useEffect(() => {
    if (activeDetailTab && !MARKET_VISIBLE_DETAIL_TABS.has(activeDetailTab)) {
      setActiveDetailTab("home");
    }
  }, [activeDetailTab]);

  const handleDetailTabChange = (tabId) => {
    if (!MARKET_VISIBLE_DETAIL_TABS.has(tabId)) return;
    setActiveDetailTab(tabId);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("tab", tabId);

    // home 탭 → 다른 탭 : push (뒤로가기 시 home 탭으로 복귀)
    // 그 외 탭 → 탭    : replace (탭 간 이동은 히스토리 쌓지 않음)
    const fromHome = activeDetailTab === "home";
    setSearchParams(nextParams, { replace: !fromHome });
  };

  // ── 탭바 드래그 슬라이드 (관성 포함) ────────────────────────────────
  // detailNavRef = 스크롤 컨테이너 (overflow-x:auto)
  // 관성: 손가락/마우스를 떼는 순간 속도를 유지하다 감속


  // ── 탭 드래그: Pointer Events + setPointerCapture ─────────────────
  // setPointerCapture 덕분에 마우스가 wrap 밖으로 나가도 추적 보장
  const applyTabOffset = (x) => {
    const wrap  = detailNavRef.current;
    const track = detailTrackRef.current;
    if (!wrap || !track) return;
    const maxScroll = -(track.scrollWidth - wrap.clientWidth);
    const clamped = Math.min(0, Math.max(maxScroll, x));
    detailRollXRef.current = clamped;
    track.style.transform = `translateX(${clamped}px)`;
  };

  // ── 탭바 드래그: mouse(PC) + touch(모바일) 분리 방식 ─────────────
  // Pointer Capture 제거 → 자식 button onClick 차단 문제 해결

  const _tabDragStart = (clientX) => {
    if (detailRollFrameRef.current) {
      cancelAnimationFrame(detailRollFrameRef.current);
      detailRollFrameRef.current = null;
    }
    detailTabDragRef.current = {
      startX:      clientX,
      startOffset: detailRollXRef.current,
      lastX:       clientX,
      lastTime:    Date.now(),
      velocity:    0,
      moved:       false,
    };
  };

  const _tabDragMove = (clientX) => {
    const drag = detailTabDragRef.current;
    if (!drag) return;
    const dx = clientX - drag.startX;
    if (Math.abs(dx) > 5) {
      drag.moved = true;
      setIsDetailTabDragging(true);
    }
    if (!drag.moved) return;
    const now = Date.now();
    const dt  = now - drag.lastTime || 1;
    drag.velocity = (clientX - drag.lastX) / dt;
    drag.lastX    = clientX;
    drag.lastTime = now;
    applyTabOffset(drag.startOffset + dx);
  };

  const _tabDragEnd = () => {
    const drag = detailTabDragRef.current;
    if (!drag) return;
    if (drag.moved && Math.abs(drag.velocity) > 0.02) {
      let vel = drag.velocity * 22;
      const friction = 0.94;
      const step = () => {
        vel *= friction;
        applyTabOffset(detailRollXRef.current + vel);
        if (Math.abs(vel) > 0.3) {
          detailRollFrameRef.current = requestAnimationFrame(step);
        } else {
          detailRollFrameRef.current = null;
        }
      };
      detailRollFrameRef.current = requestAnimationFrame(step);
    }
    // moved 상태 저장 후 약간 뒤에 리셋 (onClick보다 먼저 실행되므로)
    const wasMoved = drag.moved;
    detailTabDragRef.current = { ...drag, moved: false };
    setIsDetailTabDragging(false);
  };

  // Mouse (PC)
  const handleDetailTabMouseDown = (e) => {
    if (e.button !== 0) return;
    _tabDragStart(e.clientX);
    const onMove = (ev) => _tabDragMove(ev.clientX);
    const onUp   = () => {
      _tabDragEnd();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup",   onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup",   onUp);
  };

  // Touch (모바일)
  const handleDetailTabTouchStart = (e) => {
    _tabDragStart(e.touches[0].clientX);
  };
  const handleDetailTabTouchMove = (e) => {
    _tabDragMove(e.touches[0].clientX);
  };
  const handleDetailTabTouchEnd = () => {
    _tabDragEnd();
  };

  const scrollDetailTabs = (direction) => {
    applyTabOffset(detailRollXRef.current + (direction === "prev" ? 180 : -180));
  };

  const handleTemplateChange = (templateId) => {
    setSelectedTemplate(templateId);
  };

  const handleTemplateApply = async () => {
    const nextTemplate = selectedTemplate || room?.template || "classic";
    const actorId = currentUserId || room?.owner_user_id;

    if (!actorId) {
      await askConfirm({
        title: "로그인 필요",
        message: "템플릿 적용은 로그인 후 가능합니다.",
        confirmLabel: "확인",
        hideCancel: true,
        variant: "info",
      });
      return;
    }

    try {
      const payload = {
        template: nextTemplate,
        actorUserId: actorId,
        actorVerificationMethod: "login",
        actorVerificationCode: "",
        actorVerificationConfirmed: true,
      };
      if (room?.title) payload.title = room.title;
      if (room?.description) payload.description = room.description;

      const res = await updateRoomWithAuthentication(room.id, payload);

      await fetchData();
      setSelectedTemplate(null);
      setActiveDetailTab("home");
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "home");
        return next;
      });
      await askConfirm({
        title: "양식 적용 완료",
        message: "선택한 추모관 양식이 적용되었습니다.\n홈 탭에서 확인해 주세요.",
        confirmLabel: "확인",
        hideCancel: true,
        variant: "info",
      });
    } catch (error) {
      console.error("템플릿 적용 오류:", error);
      await askConfirm({
        title: "양식 적용 실패",
        message: error.response?.data?.detail || error.message || "템플릿 적용에 실패했습니다.",
        confirmLabel: "확인",
        hideCancel: true,
        variant: "danger",
      });
    }
  };

  const stopBgVideoPoll = useCallback(() => {
    if (bgVideoPollRef.current) {
      clearInterval(bgVideoPollRef.current);
      bgVideoPollRef.current = null;
    }
  }, []);

  const refreshBgVideos = useCallback(async (roomId) => {
    if (!roomId) return null;
    try {
      const res = await listBgVideos(roomId);
      const data = res.data || {};
      setBgVideoTracks(Array.isArray(data.items) ? data.items : []);
      const apiLimit = Number(data.limit) || 0;
      const planLimit = getPlanVideoLimit(ownerPlanCode);
      setBgVideoLimit(Math.max(apiLimit, planLimit) || planLimit || 1);
      setBgVideoUsed(Number(data.used) || 0);
      if (data.bg_video_url) {
        setRoom((prev) => (prev ? {
          ...prev,
          bg_video_url: data.bg_video_url,
          bg_video_poster_url: data.bg_video_poster_url || prev.bg_video_poster_url,
          bg_video_status: data.bg_video_status || prev.bg_video_status,
        } : prev));
      }
      return data;
    } catch (_) {
      setBgVideoLimit(getPlanVideoLimit(ownerPlanCode));
      return null;
    }
  }, [ownerPlanCode]);

  const startBgVideoPoll = useCallback((roomId) => {
    stopBgVideoPoll();
    let tries = 0;
    bgVideoPollRef.current = setInterval(async () => {
      tries += 1;
      try {
        const [statusRes] = await Promise.all([
          getBgVideoStatus(roomId),
          refreshBgVideos(roomId),
        ]);
        const st = statusRes.data?.status;
        if (st === "ready") {
          stopBgVideoPoll();
          setBgVideoMessage("✅ 배경영상 처리가 완료되었습니다. 공개화면 배경을 ‘영상’으로 전환할 수 있습니다.");
          await fetchData();
          await refreshBgVideos(roomId);
          try {
            await patchBgHeroType(roomId, "video");
            setBgHeroType("video");
          } catch (_) { /* ignore auto hero switch failure */ }
        } else if (st === "failed") {
          stopBgVideoPoll();
          const detail = statusRes.data?.error || "영상 처리에 실패했습니다. 다른 파일로 다시 시도해 주세요.";
          setBgVideoMessage("❌ " + detail);
          await fetchData();
          await refreshBgVideos(roomId);
        } else if (tries >= 40) {
          stopBgVideoPoll();
          setBgVideoMessage("⏳ 처리가 길어지고 있습니다. 잠시 후 새로고침해 주세요.");
        }
      } catch (_) { /* keep polling */ }
    }, 3000);
  }, [stopBgVideoPoll, fetchData, refreshBgVideos]);

  const measureVideoDuration = (file) => new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const el = document.createElement("video");
      el.preload = "metadata";
      el.onloadedmetadata = () => {
        const d = el.duration;
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(d) ? d : null);
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      el.src = url;
    } catch {
      resolve(null);
    }
  });

  const handleBgVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !room?.id) return;
    const maxUploadMb = 100;
    if (file.size > maxUploadMb * 1024 * 1024) {
      setBgVideoMessage(`❌ 원본은 최대 ${maxUploadMb}MB까지 올릴 수 있습니다. (서버가 15초·20MB로 자동 압축합니다)`);
      return;
    }
    const duration = await measureVideoDuration(file);
    if (duration != null && duration > 300) {
      setBgVideoMessage(`❌ 영상이 너무 깁니다. (${duration.toFixed(0)}초) 최대 5분까지, 앞 15초만 사용합니다.`);
      return;
    }
    if (bgVideoLimit > 1 && bgVideoUsed >= bgVideoLimit) {
      setBgVideoMessage(`❌ 추모영상 한도(${bgVideoLimit}컷)에 도달했습니다. 기존 영상을 삭제하거나 요금제를 업그레이드하세요.`);
      return;
    }
    const srcMb = (file.size / (1024 * 1024)).toFixed(1);
    const hint =
      duration != null && duration > 15.5
        ? `앞 15초만 사용 · ${srcMb}MB → 20MB 이하 자동 압축`
        : `${srcMb}MB → 필요 시 20MB 이하로 자동 압축`;
    setBgVideoWorking(true);
    setBgVideoMessage(`📤 업로드 중… (${hint})`);
    try {
      await uploadBgVideo(room.id, file, duration);
      setBgVideoMessage("⏳ 자동 압축·처리 중… 완료되면 반영됩니다. (길면 1~2분)");
      startBgVideoPoll(room.id);
      await fetchData();
      await refreshBgVideos(room.id);
    } catch (err) {
      const detail = err.response?.data?.detail;
      let msg;
      if (typeof detail === "string") {
        msg = detail;
      } else if (Array.isArray(detail)) {
        msg = detail.map((d) => d.msg || JSON.stringify(d)).join(", ");
      } else if (err.response?.status === 401) {
        msg = "로그인이 만료되었습니다. 다시 로그인해 주세요.";
      } else if (err.response?.status === 403) {
        msg = detail || "요금제 영상 한도에 도달했습니다.";
      } else if (err.response?.status === 413) {
        msg = "파일이 너무 큽니다. 원본 100MB 이하로 올려 주세요. (서버가 15초·20MB로 압축합니다)";
      } else if (err.response?.status === 422) {
        msg = typeof detail === "string" ? detail : "영상 파일을 서버가 받지 못했습니다. 페이지를 새로고침 후 다시 시도해 주세요.";
      } else {
        msg = err.message || "업로드 실패";
      }
      setBgVideoMessage("❌ " + msg);
    } finally {
      setBgVideoWorking(false);
    }
  };

  const handleBgVideoActivate = async (trackId) => {
    if (!room?.id || !trackId) return;
    const target = bgVideoTracks.find((t) => Number(t.id) === Number(trackId));
    if (!target || target.status !== "ready") return;

    // 1클릭 = 즉시 「공개 재생 중」. 목록 순서(상하)는 바꾸지 않음.
    const applyLocalActive = (url, poster) => {
      setBgVideoTracks((prev) => prev.map((t) => ({
        ...t,
        is_active: Number(t.id) === Number(trackId),
      })));
      setRoom((prev) => (prev ? {
        ...prev,
        bg_video_url: url || prev.bg_video_url,
        bg_video_poster_url: poster || prev.bg_video_poster_url,
        bg_video_status: "ready",
      } : prev));
    };
    applyLocalActive(target.file_url, target.poster_url);

    setBgVideoWorking(true);
    try {
      const res = await activateBgVideo(room.id, trackId);
      const item = res.data?.item;
      applyLocalActive(
        res.data?.bg_video_url || item?.file_url || target.file_url,
        res.data?.bg_video_poster_url || item?.poster_url || target.poster_url,
      );
      setBgVideoMessage("✅ 이 영상이 공개 추모관에서 재생됩니다. (다른 컷은 보관만)");
      // fetchData 생략 — room/목록 레이스로 버튼이 되돌아가는 문제 방지
      await refreshBgVideos(room.id);
    } catch (err) {
      setBgVideoMessage("❌ " + (err.response?.data?.detail || err.message || "활성화 실패"));
      await refreshBgVideos(room.id);
    } finally {
      setBgVideoWorking(false);
    }
  };

  const handleBgVideoTrackDelete = async (trackId) => {
    if (!room?.id || !trackId) return;
    if (!window.confirm("이 배경영상을 삭제할까요?")) return;
    setBgVideoWorking(true);
    try {
      await deleteBgVideoTrack(room.id, trackId);
      setBgVideoMessage("✅ 배경영상을 삭제했습니다.");
      await fetchData();
      await refreshBgVideos(room.id);
    } catch (err) {
      setBgVideoMessage("❌ " + (err.response?.data?.detail || err.message || "삭제 실패"));
    } finally {
      setBgVideoWorking(false);
    }
  };

  const handleBgVideoDeleteAll = async () => {
    if (!room?.id) return;
    if (!window.confirm("등록된 배경영상 전체를 삭제할까요?")) return;
    setBgVideoWorking(true);
    try {
      await deleteBgVideo(room.id);
      stopBgVideoPoll();
      setBgHeroType("image");
      setBgVideoMessage("✅ 배경영상 전체를 삭제했습니다.");
      await fetchData();
      await refreshBgVideos(room.id);
    } catch (err) {
      setBgVideoMessage("❌ " + (err.response?.data?.detail || err.message || "삭제 실패"));
    } finally {
      setBgVideoWorking(false);
    }
  };

  useEffect(() => {
    return () => {
      setActorVerificationCode("");
      setVerificationSent(false);
      setVerificationConfirmed(false);
      if (recognitionRef.current) recognitionRef.current.stop();
      if (bgVideoPollRef.current) clearInterval(bgVideoPollRef.current);
    };
  }, []);

  useEffect(() => {
    const urls = restorationPhotos.map((photo) => URL.createObjectURL(photo));
    setRestorationPhotoPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [restorationPhotos]);

  useEffect(() => {
    const urls = contentPackPhotos.map((photo) => URL.createObjectURL(photo));
    setContentPackPhotoPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [contentPackPhotos]);

  const runFeature = useCallback(async (action) => {
    try {
      setFeatureError("");
      await action();
    } catch (err) {
      console.error("기능 실행 오류:", err);
      setFeatureError("기능 실행에 실패했습니다.");
    }
  }, []);

  const refreshRelatedKeywords = useCallback(async () => {
    await runFeature(async () => {
      const res = await getRelatedKeywords(visitorMessage, 8);
      setRelatedKeywords(res.data.keywords.length ? res.data.keywords : fallbackKeywords);
    });
  }, [runFeature, visitorMessage]);

  useEffect(() => {
    const timer = setTimeout(refreshRelatedKeywords, 350);
    return () => clearTimeout(timer);
  }, [refreshRelatedKeywords]);

  const handleAuthenticatedUpdate = async () => {
    if (!editTitle.trim() || !editDescription.trim()) {
      alert("추모공간명과 설명을 모두 입력해 주세요.");
      return;
    }
    if (!assertHeroDescriptionOk(editDescription)) return;

    if (!currentUserId) {
      alert("로그인이 필요합니다.");
      return;
    }

    try {
      const res = await updateRoomWithAuthentication(room.id, {
        title: editTitle,
        description: editDescription,
        deceased_name: editDeceasedName.trim() || undefined,
        deceased_birth_date: editDeceasedBirth.trim() || undefined,
        deceased_death_date: editDeceasedDeath.trim() || undefined,
        memorial_name: editMemorialName.trim() || undefined,
        middle_description: editMiddleDescription.trim() || undefined,
        actorUserId: currentUserId,
        actorVerificationMethod: "login",
        actorVerificationConfirmed: true,
      });
      await fetchData();
      alert(`변경이력 ${res.data.scheduled_sms_change_count || 0}건이 저장되었고, 사용자별 익일 SMS 발송 예약도 내부 등록되었습니다.`);
    } catch (error) {
      alert(error.response?.data?.detail || "수정 인증 또는 저장에 실패했습니다.");
    }
  };

  const handleSaveMemorialInfo = async () => {
    if (!currentUserId) {
      alert("로그인이 필요합니다.");
      return;
    }
    if (!editDeceasedName.trim()) {
      alert("고인 성함을 입력해 주세요.");
      return;
    }
    if (!editTitle.trim()) {
      alert("추모관 이름을 입력해 주세요.");
      return;
    }
    if (!assertHeroDescriptionOk(editDescription)) return;

    try {
      setInfoSaving(true);
      await updateRoomWithAuthentication(room.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || undefined,
        deceased_name: editDeceasedName.trim(),
        deceased_birth_date: editDeceasedBirth.trim() || undefined,
        deceased_death_date: editDeceasedDeath.trim() || undefined,
        memorial_name: editMemorialName.trim() || `故 ${editDeceasedName.trim()}`,
        middle_description: editMiddleDescription.trim() || undefined,
        actorUserId: currentUserId,
        actorVerificationMethod: "login",
        actorVerificationConfirmed: true,
      });
      await fetchData();
      setShowMemorialEdit(false);
      alert("추모관 정보가 저장되었습니다.");
    } catch (error) {
      alert(error.response?.data?.detail || "저장에 실패했습니다.");
    } finally {
      setInfoSaving(false);
    }
  };

  const handleSendVerification = () => {
    setVerificationSent(true);
    setVerificationConfirmed(false);
    alert(`${actorVerificationMethod === "kakao" ? "카카오톡" : "휴대폰 SMS"}으로 인증번호 123456을 발송했습니다. PoC에서는 이 번호로 인증합니다.`);
  };

  const handleConfirmVerification = () => {
    if (!verificationSent) {
      alert("인증번호 발송 후 인증확인을 진행해 주세요.");
      return;
    }

    if (actorVerificationCode.trim() !== "123456") {
      setVerificationConfirmed(false);
      alert("수신 인증번호가 일치하지 않습니다. 재인증 후 다시 진행해 주세요.");
      return;
    }

    setVerificationConfirmed(true);
    alert("인증확인이 완료되었습니다. 이제 대장 변경 작업을 진행할 수 있습니다.");
  };

  const handleVisitorMessageSave = async () => {
    const message = visitorMessage.trim();

    if (!message) {
      alert("추모 메시지를 입력해 주세요.");
      return;
    }

    try {
      const body = {
        visitor_message: message,
        visitorMessage: message,
        actor_user_id: currentUserId || room.owner_user_id || null,
        actorUserId: currentUserId || room.owner_user_id || null,
        actor_verification_method: "login",
        actorVerificationMethod: "login",
        actor_verification_code: "",
        actorVerificationCode: "",
        actor_verification_confirmed: true,
        actorVerificationConfirmed: true,
      };

      const res = await updateVisitorMessage(room.id, body);
      await fetchData();

      alert(
        `추모 메시지가 저장되었습니다. 변경이력 ${
          res.data?.scheduled_sms_change_count || 0
        }건이 저장되었습니다.`
      );
    } catch (error) {
      console.error("추모 메시지 저장 오류:", error);
      alert(error.response?.data?.detail || error.message || "추모 메시지 저장에 실패했습니다.");
    }
  };

  const appendKeyboardText = (text) => setVisitorMessage((current) => `${current}${current ? " " : ""}${text}`);
  const handleBackspace = () => setVisitorMessage((current) => current.trimEnd().split(" ").slice(0, -1).join(" "));

  const handleVoiceInput = async () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMicHelp("현재 브라우저는 음성 입력을 지원하지 않습니다.");
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setMicHelp("마이크 권한이 허용되지 않았습니다.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "ko-KR";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onstart = () => {
      setIsListening(true);
      setMicHelp("말씀해 주세요. 인식된 문장이 입력창에 표시됩니다.");
    };
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0].transcript).join("");
      setVisitorMessage(transcript);
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      setMicHelp(event.error === "not-allowed" ? "음성 입력이 허용되지 않았습니다." : `음성 입력 오류: ${event.error}`);
    };
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleVisitorAnalyze = () => runFeature(async () => {
    const [voiceRes, nlpRes] = await Promise.all([
      recognizeElderVoice({ transcriptHint: visitorMessage, speechRate }),
      analyzeMemorialText(visitorMessage),
    ]);
    setVoiceResult(voiceRes.data);
    setNlpResult(nlpRes.data);
  });

  const handlePlaceSearch = useCallback(() => runFeature(async () => {
    const res = await searchMemorialPlaces({ keyword: placeKeyword, category: placeCategory });
    setPlaceResults(res.data.items);
  }), [placeCategory, placeKeyword, runFeature]);

  useEffect(() => {
    handlePlaceSearch();
  }, [handlePlaceSearch]);

  const handleLocationGuide = () => runFeature(async () => {
    const res = await guideLocation({ place_name: placeName, address, transport_mode: transportMode });
    setLocationResult(res.data);
  });

  const handleRegisterImageUrl = (overrideUrl) => runFeature(async () => {
    const candidate = typeof overrideUrl === "string" ? overrideUrl : imageUrl;
    let trimmed = String(candidate || "").trim().replace(/\\/g, "/");
    if (!trimmed) {
      alert("등록할 이미지 URL을 입력해 주세요.");
      return;
    }
    if (!currentUserId) {
      alert("로그인 후 이용해 주세요.");
      return;
    }

    // 절대 URL → pathname 추출 (로컬/운영 모두 DB에는 /uploads/... 상대경로 권장)
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const u = new URL(trimmed);
        if (u.pathname.startsWith("/uploads/")) {
          trimmed = `${u.pathname}${u.search || ""}`;
        }
      } catch {
        alert("유효한 URL 형식을 입력해 주세요.\n예: https://example.com/photo.jpg");
        return;
      }
    }

    const isUploadPath = trimmed.startsWith("/uploads/") || trimmed.startsWith("uploads/");
    const isHttpUrl = /^https?:\/\//i.test(trimmed);

    // 앨범 사진(상대 /uploads) 또는 외부 http(s) URL만 허용
    if (!isUploadPath && !isHttpUrl) {
      alert("유효한 URL 형식을 입력해 주세요.\n예: https://example.com/photo.jpg\n또는 등록 사진에서 「대표로 지정」을 사용하세요.");
      return;
    }

    if (isUploadPath && !trimmed.startsWith("/")) {
      trimmed = `/${trimmed}`;
    }

    // 외부 URL만 확장자/이미지 여부 검사 (업로드 경로는 이미 검증된 파일)
    if (isHttpUrl) {
      let parsedUrl;
      try { parsedUrl = new URL(trimmed); } catch {
        alert("유효한 URL 형식을 입력해 주세요.\n예: https://example.com/photo.jpg");
        return;
      }

      const imageExts = /\.(jpe?g|png|gif|webp|bmp|svg|avif|tiff?)(\?|$)/i;
      const looksLikeImageExt = imageExts.test(parsedUrl.pathname);

      if (!looksLikeImageExt) {
        setRestorationMessage("URL의 이미지 여부를 확인하는 중...");
        try {
          const probe = await fetch(trimmed, { method: "HEAD", mode: "no-cors" });
          const contentType = probe.headers?.get("content-type") || "";
          if (contentType && !contentType.startsWith("image/")) {
            const ok = window.confirm(
              `이 URL은 이미지 파일이 아닐 수 있습니다.\n` +
              `Content-Type: ${contentType}\n\n` +
              `그래도 등록하시겠습니까?`
            );
            if (!ok) { setRestorationMessage(""); return; }
          }
        } catch {
          const ok = window.confirm(
            "이 URL이 이미지 파일인지 확인할 수 없습니다.\n" +
            "이미지 직접 링크(jpg, png, webp 등)를 입력해야 대표사진으로 표시됩니다.\n\n" +
            "그래도 등록하시겠습니까?"
          );
          if (!ok) { setRestorationMessage(""); return; }
        }
      }
    }

    setRestorationMessage("");
    await registerRoomImageUrl(room.id, trimmed, {
      actorUserId: currentUserId,
      actorVerificationMethod: verificationConfirmed ? actorVerificationMethod : "login",
      actorVerificationCode: verificationConfirmed ? actorVerificationCode : "",
      actorVerificationConfirmed: true,
    });
    await fetchData({ soft: true });
    setImageUrl("");
    restoreAppFocus();
    alert("대표사진이 등록되었습니다.");
  });

  const handleContentGenerate = () => runFeature(async () => {
    const res = await generateMemorialContent({
      room_title: room?.title || "고인",
      memories,
      tone,
      content_type: contentType,
    });
    setContentResult(res.data);
  });

  const handleMusicGen = async (mood = "warm") => {
    try {
      setMusicgenWorking(true);
      const res = await API.post("/assistive/musicgen/generate", null, {
        params: {
          room_id: id,
          current_user_id: currentUserId,
          current_user_role: currentUserRole,
          mood,
          duration: 20,
          model: "small",
        },
      });
      setMusicgenResult(res.data);
      if (res.data?.playlist) {
        // contentPackResult null이어도 항상 playlist 업데이트
        setContentPackResult((prev) => ({
          ...(prev || {}),
          playlist: { ...(prev?.playlist || {}), tracks: res.data.playlist },
        }));
      }
    } catch (err) {
      console.error("MusicGen 오류:", err);
    } finally {
      setMusicgenWorking(false);
    }
  };

  const applyBgmPayload = (data) => {
    if (!data) return;
    setBgmTracks(Array.isArray(data.bgm_tracks) ? data.bgm_tracks : []);
    setBgmAutoplay(data.bgm_autoplay !== false);
    {
      const v = Number(data.bgm_volume);
      setBgmVolume(Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 40);
    }
    setBgmPlaybackMode(data.bgm_playback_mode || "sequential");
    setBgmSelectedTrackId(data.bgm_selected_track_id || null);
    setBgmTitle(data.bgm_title || "");
    setRoom((prev) => (prev ? {
      ...prev,
      bgm_url: data.bgm_url,
      bgm_title: data.bgm_title,
      bgm_autoplay: data.bgm_autoplay,
      bgm_volume: data.bgm_volume,
      bgm_playback_mode: data.bgm_playback_mode,
      bgm_selected_track_id: data.bgm_selected_track_id,
      bgm_tracks: data.bgm_tracks || [],
    } : prev));
  };

  const handleBgmUpload = async () => {
    if (!bgmFile) { setBgmMessageTone("error"); setBgmMessage("음악 파일을 선택해주세요."); return; }
    if (!currentUserId) { setBgmMessageTone("error"); setBgmMessage("로그인이 필요합니다."); return; }
    if (bgmTracks.length >= 10) { setBgmMessageTone("error"); setBgmMessage("최대 10곡까지 등록할 수 있습니다."); return; }
    const fname = String(bgmFile.name || "").toLowerCase();
    const okExt = [".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac"];
    if (!okExt.some((ext) => fname.endsWith(ext))) {
      setBgmMessageTone("error");
      setBgmMessage("음악 파일만 등록할 수 있습니다. (mp3, wav, ogg, m4a, aac, flac) — 영상(mp4)은 배경영상 메뉴를 이용해 주세요.");
      return;
    }
    setBgmWorking(true);
    setBgmMessageTone("info"); setBgmMessage("업로드 중...");
    try {
      const fd = new FormData();
      fd.append("file", bgmFile);
      fd.append("bgm_title", bgmTitle);
      fd.append("bgm_autoplay", bgmAutoplay ? "true" : "false");
      fd.append("bgm_volume", String(bgmVolume));
      const res = await API.post(
        `/memorial-rooms/${room.id}/bgm/upload`,
        fd,
        { params: { current_user_id: currentUserId, current_user_role: currentUserRole } }
      );
      applyBgmPayload(res.data);
      setBgmMusicLocked(false);
      const total = Array.isArray(res.data?.bgm_tracks)
        ? res.data.bgm_tracks.length
        : (Number(res.data?.bgm_track_count) || 0);
      setBgmMessageTone("ok"); setBgmMessage(`등록 완료 (${total}/10)`);
      setBgmFile(null);
      setBgmTitle("");
      try {
        const tr = await API.get(`/memorial-rooms/${room.id}/bgm/tracks`);
        applyBgmPayload(tr.data);
      } catch (_) { /* ignore */ }
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code === "MEMORIAL_MUSIC_LOCKED") {
        setBgmMusicLocked(true);
        setBgmMessageTone("error");
        setBgmMessage(
          (typeof detail === "object" && detail.message)
            || "현재 요금제에서는 배경음악을 사용할 수 없습니다."
        );
      } else {
        let msg = err.message;
        if (typeof detail === "string") msg = detail;
        else if (detail && typeof detail === "object") msg = detail.message || JSON.stringify(detail);
        setBgmMessageTone("error"); setBgmMessage("업로드 실패: " + msg);
      }
    } finally {
      setBgmWorking(false);
    }
  };

  const handleBgmDeleteTrack = async (trackId) => {
    if (!window.confirm("이 곡을 삭제할까요?")) return;
    try {
      const res = await API.delete(`/memorial-rooms/${room.id}/bgm/tracks/${trackId}`, {
        params: { current_user_id: currentUserId, current_user_role: currentUserRole },
      });
      applyBgmPayload(res.data);
      setBgmMessageTone("ok"); setBgmMessage("곡이 삭제됐습니다.");
    } catch (err) {
      setBgmMessageTone("error"); setBgmMessage("삭제 실패: " + (err.response?.data?.detail?.message || err.response?.data?.detail || err.message));
    }
  };

  const handleBgmSaveSettings = async () => {
    try {
      const res = await API.put(`/memorial-rooms/${room.id}/bgm/settings`, null, {
        params: {
          current_user_id: currentUserId,
          current_user_role: currentUserRole,
          bgm_autoplay: bgmAutoplay,
          bgm_volume: bgmVolume,
          bgm_playback_mode: bgmPlaybackMode,
          bgm_selected_track_id: bgmSelectedTrackId || undefined,
        },
      });
      applyBgmPayload(res.data);
      setBgmMusicLocked(false);
      setBgmMessageTone("ok"); setBgmMessage("재생 설정 저장됨");
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.code === "MEMORIAL_MUSIC_LOCKED") {
        setBgmMusicLocked(true);
        setBgmMessageTone("error");
        setBgmMessage(
          (typeof detail === "object" && detail.message)
            || "현재 요금제에서는 배경음악을 사용할 수 없습니다."
        );
      } else {
        setBgmMessageTone("error"); setBgmMessage("저장 실패");
      }
    }
  };

  const handleBgmDelete = async () => {
    if (!window.confirm("등록된 배경음악을 모두 삭제할까요?")) return;
    try {
      await API.delete(`/memorial-rooms/${room.id}/bgm`, {
        params: { current_user_id: currentUserId, current_user_role: currentUserRole },
      });
      applyBgmPayload({
        bgm_url: null, bgm_title: null, bgm_autoplay: true, bgm_volume: 40,
        bgm_playback_mode: "sequential", bgm_selected_track_id: null, bgm_tracks: [],
      });
      setBgmMessageTone("ok"); setBgmMessage("전체 삭제됐습니다.");
      setBgmFile(null); setBgmTitle("");
    } catch (err) {
      setBgmMessageTone("error"); setBgmMessage("삭제 실패: " + (err.response?.data?.detail || err.message));
    }
  };

    const handleContentPackGenerate = () => runFeature(async () => {
    setContentPackWorking(true);
    setContentPackMessage("AI 추모 콘텐츠 팩을 생성하는 중입니다.");
    try {
      const res = await generateMultimediaMemorialPack({
        roomId: room?.id,
        currentUserId,
        currentUserRole,
        roomTitle: room?.title || "고인",
        memories,
        mood: contentPackMood,
        shareUrl: `${window.location.origin}/memorial/${room?.id}/public`,
        photos: contentPackPhotos,
      });
      setContentPackResult(res.data);
      setContentPackMessage("카드뉴스, 플레이리스트, QR 공유 링크가 생성되었습니다.");
    } finally {
      setContentPackWorking(false);
    }
  });

  const startAvatarProgress = () => {
    let progress = 3;
    setAvatarProgress(progress);
    setAvatarProgressText("아바타 생성 준비 중...");

    const timer = setInterval(() => {
      progress += Math.random() * 6;

      if (progress < 25) setAvatarProgressText("사진과 음성 파일을 분석하는 중...");
      else if (progress < 55) setAvatarProgressText("AI 아바타 영상 소스를 생성하는 중...");
      else if (progress < 80) setAvatarProgressText("음성과 영상을 합성하는 중...");
      else setAvatarProgressText("최종 MP4 파일을 저장하는 중...");

      if (progress >= 95) progress = 95;
      setAvatarProgress(Math.floor(progress));
    }, 1200);

    return timer;
  };

  const runAssetGeneration = (generationMode) =>
    runFeature(async () => {
      // ── 입력값 검증 ──
      if (!restorationConsent) {
        setRestorationMessage("⚠️ 유가족 동의 체크박스를 먼저 확인해 주세요.");
        return;
      }

      const photoOk =
        restorationPhotos.length > 0 || Number(restorationPhotoCount) > 0;

      if (!photoOk) {
        setRestorationMessage(
          "⚠️ 사진 데이터가 필요합니다. 사진을 업로드하거나 사진 데이터 수를 입력해 주세요."
        );
        return;
      }

      setRestorationWorking(true);

      const progressTimer =
        generationMode === "avatar_video" ? startAvatarProgress() : null;

      setRestorationMessage(
        generationMode === "avatar_video"
          ? "추모 아바타 패키지를 생성하는 중입니다."
          : "AI 렌더 이미지를 생성하는 중입니다."
      );

      try {
        const hasAssets = restorationPhotos.length > 0 || restorationAudio;

        const res = hasAssets
          ? await generateRestorationFromAssets({
              roomId: room?.id,
              currentUserId,
              currentUserRole,
              generationMode,
              roomTitle: room?.title || "고인",
              photos: restorationPhotos,
              audio: restorationAudio,
              voiceSampleSeconds: Number(voiceSampleSeconds) || 0,
              memories,
              conceptDescription: restorationConcept,
              situationDescription: generationMode === "avatar_video"
                ? buildAvatarSituationPayload(avatarSceneType, avatarWindLevel, avatarSituation)
                : (avatarSituation || restorationConcept),
              avatarScriptText,
              consentConfirmed: restorationConsent,
            })
          : await generateRestorationModule({
              room_title: room?.title || "고인",
              photo_count: Number(restorationPhotoCount) || 0,
              voice_sample_seconds: Number(voiceSampleSeconds) || 0,
              memories,
              consent_confirmed: restorationConsent,
            });

        if (progressTimer) {
          clearInterval(progressTimer);
        }

        if (generationMode === "avatar_video") {
          setAvatarProgress(100);
          setAvatarProgressText("추모 아바타 생성이 완료되었습니다.");
        }

        const resultData = res?.data || null;

        const videoUrl =
          resultData?.avatar_media?.video_url ||
          resultData?.avatar_media?.generated_video_url ||
          resultData?.avatar_media?.output_video_url ||
          resultData?.avatarMedia?.videoUrl ||
          resultData?.video_package?.avatar_media?.video_url ||
          resultData?.video_package?.avatar_media?.generated_video_url ||
          resultData?.video_package?.avatar_media?.output_video_url ||
          resultData?.generated_video_url ||
          resultData?.output_video_url ||
          resultData?.video_url ||
          null;

        if (videoUrl) {
          setAvatarVideoUrl(videoUrl);
          setIsAvatarModalOpen(true);
        } else {
          setAvatarVideoUrl(null);
          setIsAvatarModalOpen(false);
        }

        setRestorationResult(resultData);

        setRestorationPhotoCount(
          restorationPhotos.length > 0
            ? restorationPhotos.length
            : restorationPhotoCount
        );

        setRestorationMessage(
          generationMode === "avatar_video"
            ? "사진·음성·생전 기록 기반 추모 아바타 패키지가 생성되었습니다."
            : "현실감 전신 AI 렌더 생성 요청이 완료되었습니다."
        );

        if (hasAssets) {
          await fetchData();
        }
      } catch (error) {
        if (progressTimer) {
          clearInterval(progressTimer);
        }

        if (generationMode === "avatar_video") {
          setAvatarProgressText("아바타 생성 중 오류가 발생했습니다.");
        }

        const errMsg =
          error?.response?.data?.detail ||
          error?.message ||
          "AI 복원 생성에 실패했습니다.";

        setRestorationMessage(`⚠️ 오류: ${errMsg}`);
        setRestorationResult(null);
        setAvatarVideoUrl(null);
        setIsAvatarModalOpen(false);
      } finally {
        setRestorationWorking(false);
      }
    });

  const handleRestorationGenerate = () =>
    runAssetGeneration("full_body_render");

  const handleAvatarGenerate = () =>
    runAssetGeneration("avatar_video");

  const handleFaceRestorationGenerate = () => runFeature(async () => {
    if (!restorationConsent) {
      setRestorationMessage("⚠️ 유가족 동의 체크박스를 먼저 확인해 주세요.");
      return;
    }
    if (restorationPhotos.length === 0 && Number(restorationPhotoCount) === 0) {
      setRestorationMessage("⚠️ 사진 데이터를 먼저 업로드하거나 사진 수를 입력해 주세요.");
      return;
    }
    setRestorationWorking(true);
    setRestorationMessage("안면 복원 MVP를 실행하는 중입니다.");
    try {
      const res = await generateFaceRestoration({
        room_title: room?.title || "고인",
        photo_count: Number(restorationPhotoCount) || 0,
        consent_confirmed: restorationConsent,
        concept_description: restorationConcept,
      });
      setFaceRestorationResult(res.data);
      setRestorationMessage("안면 복원 MVP 후보 생성이 완료되었습니다.");
    } finally {
      setRestorationWorking(false);
    }
  });

  const handleVoiceSynthesisGenerate = () => runFeature(async () => {
    if (!restorationConsent) {
      setRestorationMessage("⚠️ 유가족 동의 체크박스를 먼저 확인해 주세요.");
      return;
    }
    if (Number(voiceSampleSeconds) === 0) {
      setRestorationMessage("⚠️ 음성 샘플 시간(초)을 입력해 주세요. 음성 합성에는 최소 음성 샘플이 필요합니다.");
      return;
    }
    setRestorationWorking(true);
    setRestorationMessage("음성 합성 프로필을 생성하는 중입니다.");
    try {
      const res = await generateVoiceSynthesis({
        room_title: room?.title || "고인",
        voice_sample_seconds: Number(voiceSampleSeconds) || 0,
        script: memories,
        consent_confirmed: restorationConsent,
        concept_description: restorationConcept,
      });
      setVoiceSynthesisResult(res.data);
      setRestorationMessage("음성 합성 고도화 프로필이 생성되었습니다.");
    } finally {
      setRestorationWorking(false);
    }
  });

  // 공유 링크 복사 함수 추가
    const handleCopyShareUrl = async () => {
      const url = `${window.location.origin}/memorial/${id}/public`;
      try {
        await navigator.clipboard.writeText(url);
        alert("공유 링크가 복사되었습니다.");
      } catch (err) {
        alert("링크 복사에 실패했습니다.");
      }
    };

  if (loading) {
    return <main className="page-shell"><p className="status-text">추모공간을 불러오는 중입니다.</p></main>;
  }
    
  if (!room) {
    return <main className="page-shell"><p className="status-text">추모공간 정보를 찾을 수 없습니다.</p></main>;
  }

  const latestFullBodyRender =
    restorationResult?.video_package?.full_body_render ||
    restorationAssets?.[0]?.result?.video_package?.full_body_render ||
    { status: "not_started" };
  const aiPanelMeta = {
    service: ["Place & Content", "위치 안내"],
    schedule: ["Memorial Schedule", "추모일정 관리"],
    pack: ["AI Content Pack", "AI 추모 콘텐츠 팩"],
    video: ["AI Memorial Video", "AI 추모 영상"],
    lists: ["List View", "전체 리스트 조회"],
    render: ["AI Render", "현실감 전신 AI 렌더링"],
    avatar: ["AI Memorial Avatar", "AI 추모 아바타 생성"],
  }[activeDetailTab] || ["AI", "AI 기능"];

  const currentTemplate = selectedTemplate || room.template || "classic";

  const templateOptions = getMemorialTemplateOptions();

  return (
  <main id="main-content" tabIndex={-1} className="page-shell detail-page-shell user-site-page" style={{ paddingTop: 108 }}>
      {/* ── 상단 고정 영역: NAV(60px) + 탭바(48px) = 108px ── */}
      <div className="memorial-detail-fixed-header" style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 9999 }}>

        {/* NAV 바 */}
        <div className="memorial-nav-bar" style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          flexWrap: "nowrap",
          padding: "0 24px", height: 56,
          background: "var(--eruso-glass-nav, rgba(250,248,245,0.96))",
          backdropFilter: "blur(22px) saturate(140%)",
          WebkitBackdropFilter: "blur(22px) saturate(140%)",
          borderBottom: "1px solid var(--eruso-nav-border, rgba(31,53,86,0.06))",
          boxSizing: "border-box",
        }}>
          {/* 로고 */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 auto", minWidth: 0, overflow: "hidden" }}>
            <div style={{
              width: 36, height: 36, borderRadius: 2,
              background: "var(--eruso-gradient-navy)",  /* ★ LG */
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <span style={{ color: "var(--eruso-gold-600)", fontSize: 20, fontWeight: 800 }}>E</span>
            </div>
            <div>
              <div className="memorial-brand-text" style={{ color: "var(--eruso-gold-600)", fontSize: 20, fontWeight: 600, letterSpacing: "0.06em", marginTop: 2 }}>영원한 기억 속으로</div>
            </div>
          </div>

          {/* 우측 액션: 데스크톱 버튼 / 모바일 햄버거 */}
          {(() => {
            const _u = getCurrentUser();
            if (!_u) return null;
            return (
              <>
                <div className="memorial-nav-desktop" style={{ display:"flex", alignItems:"center", gap:5, flexShrink:0 }}>
                  <span style={{ fontSize:13, color:"var(--eruso-ink-500)", display:"flex", alignItems:"center", gap:5 }}>
                    <User size={14} color="var(--eruso-navy-700,#304D73)" weight="light" />
                    <strong style={{ color:"var(--eruso-navy-700,#304D73)" }}>{_u.name || _u.login_id}</strong> 님
                  </span>
                  <button type="button" onClick={handleNavBack} style={NAV_CARD_STYLE}>
                    <ArrowLeft size={16} weight="regular" /><span>뒤로</span>
                  </button>
                  <button type="button" onClick={handleNavHome} style={NAV_CARD_INVERTED}>
                    <House size={16} weight="regular" color="#F7F1E6" /><span>{isAdminEditor || fromAdminConsole ? "관리 홈" : "메인"}</span>
                  </button>
                  <button type="button" onClick={handleNavLogout} style={NAV_CARD_STYLE}>
                    <Lock size={16} weight="regular" /><span>로그아웃</span>
                  </button>
                </div>
                <div className="memorial-nav-mobile" style={{ display: "none", flexShrink: 0 }}>
                  <HamburgerButton onClick={() => setNavMenuOpen(true)} />
                </div>
              </>
            );
          })()}
        </div>

        {/* ── 탭바 (48px) — 핸드오프 6탭 + 골드 언더라인 ── */}
        <div className="memorial-tab-bar" style={{
          background: "var(--eruso-cream-50,#FAF8F5)",
          borderBottom: "1px solid var(--eruso-nav-border, rgba(31,53,86,0.06))",
          padding: "0 32px",
          boxShadow: "none",
        }}>
          <div style={{ display:"flex", alignItems:"stretch", gap:2, overflowX:"auto", scrollbarWidth:"none" }}>
            {visiblePrimaryTabs.map(({ id, label, Icon }) => {
              const isActive = activeDetailTab === id;
              const locked = isContentTabLocked(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleDetailTabChange(id)}
                  style={{
                    background: "transparent",
                    border: "none",
                    borderBottom: isActive ? "2px solid var(--eruso-gold-600,#C7A65B)" : "2px solid transparent",
                    padding: "0 16px",
                    height: 48,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
                    fontSize: 14,
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? "var(--eruso-navy-700,#304D73)" : (locked ? "var(--eruso-ink-400,#94a3b8)" : "var(--eruso-ink-500,#6B7280)"),
                    letterSpacing: "-0.011em",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    transition: "color 0.15s, border-color 0.15s",
                    opacity: locked ? 0.82 : 1,
                  }}
                >
                  <Icon size={16} weight={isActive ? "fill" : "light"} />
                  {label}
                  {locked ? <Lock size={12} weight="bold" aria-label="기능 제한" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 햄버거 드로어 — fixed header 밖에 두어 재진입 시 잔여 딤/클릭 차단 방지 */}
      {(() => {
        const _u = getCurrentUser();
        if (!_u) return null;
        return (
          <MobileSitemapDrawer
            open={navMenuOpen}
            onClose={() => setNavMenuOpen(false)}
            title="추모관 메뉴"
            subtitle={_u.name || _u.login_id || ""}
            items={[
              ...visiblePrimaryTabs.map(({ id: tabId, label, Icon }) => ({
                id: `tab-${tabId}`,
                label,
                icon: Icon ? <Icon {...SITEMAP_ICON_PROPS} /> : null,
                active: activeDetailTab === tabId,
                onClick: () => handleDetailTabChange(tabId),
              })),
              {
                id: "app-home",
                label: isAdminEditor || fromAdminConsole ? "관리 홈" : "메인",
                icon: <House {...SITEMAP_ICON_PROPS} color="#F7F1E6" />,
                onClick: handleNavHome,
                variant: "inverted",
              },
              { id: "back", label: "뒤로", icon: <ArrowLeft {...SITEMAP_ICON_PROPS} />, onClick: handleNavBack },
            ]}
            footerItems={[
              {
                id: "logout",
                label: "로그아웃",
                icon: <SignOut {...SITEMAP_ICON_PROPS} />,
                onClick: handleNavLogout,
              },
            ]}
          />
        );
      })()}

      {activeDetailTab === "home" && (
        <section
          className="memorial-home-section"
          style={{
          padding: "24px 32px 80px",
          background: "var(--eruso-cream-50)",
          minHeight: "calc(100vh - 108px)",
        }}>

          {/* ── 고인 정보 히어로 배너 (Design System v0.2) ── */}
          <div
            className="memorial-home-hero"
            style={{
            position: "relative",
            borderRadius: 2,
            overflow: "hidden",
            marginBottom: 28,
            minHeight: 200,
            background: `linear-gradient(135deg, rgba(31,53,86,0.88) 0%, rgba(48,77,115,0.75) 100%), url(${room?.bg_image_url ? getBackendAssetUrl(room.bg_image_url) : getPublicTemplateHeroImage(room?.template || "classic")}) center/cover`,
          }}>
            {/* 하단 페이드 오버레이 */}
            <div style={{ position:"absolute", inset:0, background:"linear-gradient(to top, rgba(31,53,86,0.6) 0%, transparent 60%)", pointerEvents:"none" }} />

            <div
              className="memorial-home-hero-inner"
              style={{ position:"relative", padding:"36px 36px 32px", display:"flex", alignItems:"flex-end", gap:24, flexWrap:"wrap" }}
            >
              {/* 고인 포트레이트 — Vintage Vignette on-banner */}
              <div
                className="memorial-home-hero-portrait"
                style={{
                width:96, height:96,
                borderRadius:"50%",
                flexShrink:0,
                position:"relative",
                /* Museum-frame: 골드 그라디언트 외곽 패딩 */
                padding:3,
                background:"linear-gradient(135deg,#c9a86c 0%,#8b6d3f 45%,#c9a86c 100%)",
                boxShadow:
                  "0 0 0 1px rgba(199,166,91,0.55)," +
                  "0 0 20px 6px rgba(199,166,91,0.20)," +
                  "0 12px 32px rgba(0,0,0,0.55)," +
                  "0 4px 10px rgba(0,0,0,0.40)",
              }}>
                {/* 내부 원형 크롭 컨테이너 */}
                <div style={{
                  width:"100%", height:"100%",
                  borderRadius:"50%",
                  overflow:"hidden",
                  position:"relative",
                  background:"rgba(31,53,86,0.4)",
                }}>
                  {room?.image_url ? (
                    <>
                      <img
                        src={getBackendAssetUrl(room.image_url)}
                        alt={room.title}
                        style={{
                          width:"100%", height:"100%", objectFit:"cover", display:"block",
                          /* Vintage: 세피아+비네팅 느낌 */
                          filter:"sepia(0.12) saturate(0.88) contrast(1.06) brightness(0.96)",
                        }}
                      />
                      {/* 내부 비네팅 오버레이 */}
                      <div style={{
                        position:"absolute", inset:0, borderRadius:"50%",
                        background:"radial-gradient(circle at center, transparent 52%, rgba(0,0,0,0.32) 100%)",
                        pointerEvents:"none",
                      }} />
                      {/* 상단 촛불 반사광 */}
                      <div style={{
                        position:"absolute", inset:0, borderRadius:"50%",
                        background:"linear-gradient(165deg, rgba(255,240,200,0.14) 0%, transparent 38%)",
                        pointerEvents:"none",
                      }} />
                    </>
                  ) : (
                    <div style={{
                      width:"100%", height:"100%", display:"flex",
                      alignItems:"center", justifyContent:"center", fontSize:36,
                    }}>🕊️</div>
                  )}
                </div>
              </div>

              {/* 이름 / 날짜 */}
              <div className="memorial-home-hero-copy" style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:11, fontWeight:500, letterSpacing:"0.14em",
                  textTransform:"uppercase", color:"var(--eruso-gold-500)", marginBottom:8 }}>
                  영원한 기억
                </div>
                <h2 style={{ margin:"0 0 6px", fontSize:28, fontWeight:700,
                  color:"var(--eruso-cream-100)", letterSpacing:"-0.018em", lineHeight:1.35,
                  wordBreak:"keep-all", overflowWrap:"break-word" }}>
                  {memorialRoomTitle(room)} 추모관
                </h2>
                <div style={{ fontSize:13, color:"rgba(245,241,232,0.75)", letterSpacing:"-0.011em",
                  wordBreak:"keep-all", overflowWrap:"break-word", lineHeight:1.55 }}>
                  {(room?.deceased_birth_date || room?.deceased_death_date) && (
                    <div>
                      {room?.deceased_birth_date || ""}
                      {room?.deceased_birth_date && room?.deceased_death_date ? " · " : ""}
                      {room?.deceased_death_date || ""}
                    </div>
                  )}
                  {room?.description ? (
                    <p style={{ margin:"8px 0 0", opacity:0.92 }}>{room.description}</p>
                  ) : null}
                </div>
              </div>

              {/* 액션 버튼 — 한 줄 정렬 */}
              <div className="memorial-home-hero-actions" style={{ display:"flex", flexDirection:"row", flexWrap:"nowrap", gap:10, flexShrink:0, width:"100%", maxWidth:440 }}>
                {canEditMemorial && (
                  <button
                    type="button"
                    onClick={() => setShowMemorialEdit((v) => !v)}
                    style={{
                      display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6,
                      padding:"9px 14px", borderRadius:2, flex:"1 1 0", minWidth:0,
                      background:"rgba(199,166,91,0.22)",
                      border:"1px solid rgba(245,241,232,0.42)",
                      color:"var(--eruso-cream-100)",
                      fontSize:13, fontWeight:600, cursor:"pointer", whiteSpace:"nowrap",
                    }}
                  >
                    {showMemorialEdit ? "수정 닫기" : "추모관 정보 수정"}
                  </button>
                )}
                <a
                  href={`/memorial/${room?.id}/view${fromAdminConsole || isAdminEditor ? "?from=admin" : ""}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    // SPA Link 대신 네이티브 앵커 — 현재 편집 창이 새 경로로 덮이지 않도록
                    e.preventDefault();
                    const path = `/memorial/${room?.id}/view${fromAdminConsole || isAdminEditor ? "?from=admin" : ""}`;
                    if (!openInNewTab(`${window.location.origin}${path}`)) {
                      alert("새 창이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요.");
                    }
                  }}
                  style={{
                    display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6,
                    padding:"9px 14px", borderRadius:2, flex:"1 1 0", minWidth:0,
                    background:"rgba(255,255,255,0.10)",
                    border:"1px solid rgba(245,241,232,0.32)",
                    color:"var(--eruso-cream-100)", textDecoration:"none",
                    fontSize:13, fontWeight:500, whiteSpace:"nowrap",
                  }}>
                  추모관 보기
                </a>
              </div>
            </div>
          </div>

          {canEditMemorial && showMemorialEdit && (
            <div style={{
              background:"#fff",
              border:"1px solid rgba(31,53,86,0.10)",
              borderRadius:2,
              padding:"20px 22px",
              marginBottom:20,
              boxShadow:"0 2px 12px rgba(28,42,68,0.06)",
            }}>
              <h3 style={{ margin:"0 0 16px", fontSize:16, fontWeight:800, color:"var(--eruso-navy-900)" }}>
                추모관 정보 수정
              </h3>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(220px, 1fr))", gap:12, marginBottom:12 }}>
                <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)" }}>
                  고인 성함 *
                  <input value={editDeceasedName} onChange={(e) => setEditDeceasedName(e.target.value)} />
                </label>
                <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)" }}>
                  추모관 이름 *
                  <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                </label>
                <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)" }}>
                  표시 이름 (memorial)
                  <input value={editMemorialName} onChange={(e) => setEditMemorialName(e.target.value)} placeholder="예: 故 홍길동" />
                </label>
                <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)" }}>
                  생년월일
                  <input value={editDeceasedBirth} onChange={(e) => setEditDeceasedBirth(e.target.value)} placeholder="YYYY-MM-DD" />
                </label>
                <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)" }}>
                  기일
                  <input value={editDeceasedDeath} onChange={(e) => setEditDeceasedDeath(e.target.value)} placeholder="YYYY-MM-DD" />
                </label>
              </div>
              <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:12 }}>
                고인 소개 (공개 화면 좌측 상단)
                <textarea
                  value={editDescription}
                  onChange={(e) =>
                    setEditDescription(applyHeroDescriptionInput(e.target.value, editDescription))
                  }
                  rows={3}
                  style={{ resize:"vertical" }}
                />
                <span style={{ fontSize:12, fontWeight:500, color:"var(--eruso-ink-400)", textAlign:"right" }}>
                  {editDescription.length}/{HERO_DESCRIPTION_MAX_LEN}자
                </span>
              </label>
              <label style={{ display:"flex", flexDirection:"column", gap:6, fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:16 }}>
                인생 이야기 (공개 화면 하단)
                <textarea value={editMiddleDescription} onChange={(e) => setEditMiddleDescription(e.target.value)} rows={2} style={{ resize:"vertical" }} placeholder="생애, 특별한 기억 등" />
              </label>
              <button
                type="button"
                className="primary-button"
                onClick={handleSaveMemorialInfo}
                disabled={infoSaving}
              >
                {infoSaving ? "저장 중..." : "저장"}
              </button>
            </div>
          )}

          {/* ── 배경 유형 선택 (이미지 | 영상) ── */}
          <div className="bg-hero-type-card" style={{
            background: "rgba(255,255,255,0.92)",
            border: "1px solid rgba(199,166,91,0.22)",
            borderRadius: 2, padding: "16px 18px", marginBottom: 20,
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--eruso-navy-700,#304D73)", marginBottom: 12, wordBreak: "keep-all" }}>
              공개화면 배경
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[
              { value: "image", label: "이미지", desc: "등록된 배경 이미지 사용" },
              { value: "video", label: "영상",   desc: room?.bg_video_status === "ready" ? "등록된 배경영상 재생" : "영상 없음 (먼저 업로드)" },
            ].map(opt => {
              const isSelected = bgHeroType === opt.value;
              const disabled   = opt.value === "video" && room?.bg_video_status !== "ready";
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled || bgHeroWorking}
                  onClick={async () => {
                    if (disabled || bgHeroWorking || isSelected) return;
                    setBgHeroWorking(true);
                    setBgHeroMessage("");
                    try {
                      await patchBgHeroType(room.id, opt.value);
                      setBgHeroType(opt.value);
                      setBgHeroMessage(`공개 화면 배경을 '${opt.label}'로 변경했습니다.`);
                    } catch (e) {
                      setBgHeroMessage(getApiErrorMessage(e, "변경에 실패했습니다."));
                    } finally {
                      setBgHeroWorking(false);
                    }
                  }}
                  style={{
                    display: "flex", flexDirection: "column", alignItems: "flex-start",
                    padding: "12px 14px", borderRadius: 2,
                    cursor: disabled || bgHeroWorking ? "not-allowed" : "pointer",
                    border: isSelected ? "2px solid #1F3556" : "1.5px solid rgba(31,53,86,0.14)",
                    background: isSelected ? "rgba(31,53,86,0.08)" : "#fff",
                    opacity: disabled ? 0.5 : 1,
                    textAlign: "left", minWidth: 0, width: "100%",
                    boxShadow: isSelected ? "0 4px 12px rgba(31,53,86,0.12)" : "none",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: isSelected ? "#1F3556" : "#9CA3AF", marginBottom: 4 }}>
                    {isSelected ? "✓ 선택됨" : "선택"}
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: "#1F3556", wordBreak: "keep-all" }}>
                    {opt.label}
                  </span>
                  <span style={{ fontSize: 11, color: "#6B7280", marginTop: 4, lineHeight: 1.4, wordBreak: "keep-all" }}>{opt.desc}</span>
                </button>
              );
            })}
            </div>
            {bgHeroWorking && <p style={{ margin: "12px 0 0", fontSize: 12, color: "#6B7280" }}>저장 중…</p>}
            {bgHeroMessage && !bgHeroWorking && (
              <p style={{
                margin: "12px 0 0", fontSize: 12, lineHeight: 1.5, wordBreak: "keep-all",
                padding: "10px 12px", borderRadius: 2,
                background: /실패|만료|인증|필요/.test(bgHeroMessage) ? "rgba(220,38,38,0.08)" : "rgba(21,128,61,0.08)",
                color: /실패|만료|인증|필요/.test(bgHeroMessage) ? "#dc2626" : "#15803d",
              }}>
                {bgHeroMessage}
              </p>
            )}
          </div>

          {/* BGM은 공개 추모관(/view)에서만 재생 — 편집 화면에서는 재생하지 않음 */}


          {/* ── 추모 행위 3버튼 (DB 누적) ── */}
          <MemorialTributeActions
            roomId={room?.id}
            counts={tributeCounts}
            onCountsChange={setTributeCounts}
          />
          {/* ══ 서비스 카드: 소유자 요금제 기준 (관리자도 동일 — 무료면 잠금 표시) ══ */}
            <div>
              <h3 style={{ margin:"0 0 8px", fontSize:15, fontWeight:700, color:"var(--eruso-ink-600)",
                display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                {isAdmin(currentUser) ? (
                  <Wrench size={18} weight="regular" color="var(--eruso-ink-600)" aria-hidden />
                ) : null}
                추모관 서비스
                {permissionMeta?.planLabel ? (
                  <span style={{
                    fontSize:11, fontWeight:700, letterSpacing:"0.02em",
                    color:"var(--eruso-ink-500)", background:"var(--eruso-cream-100,#F5F1E8)",
                    border:"1px solid var(--eruso-ink-200,#e2e8f0)", borderRadius:2,
                    padding:"3px 10px",
                  }}>
                    {permissionMeta.planLabel}
                  </span>
                ) : null}
              </h3>
              {permissionMeta?.permissionSummary ? (
                <p style={{ margin:"0 0 16px", fontSize:12, color:"var(--eruso-ink-400)" }}>
                  이용 가능: {permissionMeta.permissionSummary}
                </p>
              ) : (
                <div style={{ marginBottom:16 }} />
              )}
              <div style={{
                display:"grid",
                gridTemplateColumns:"repeat(auto-fill, minmax(220px, 1fr))",
                gap:14,
              }}>
                {[
                  ...permissionTabs,
                  ...(canEditMemorial
                    ? [{ tab_id: "template", label: "추모관 템플릿", is_enabled: true, tier_locked: false }]
                    : []),
                ]
                  .filter((tab) => {
                    const detailId = ({
                      message: "message", photo: "photo", schedule: "schedule",
                      guestbook: "guestbook", service: "service", pack: "pack",
                      video: "video", render: "render", avatar: "avatar",
                    })[tab.tab_id] || tab.tab_id;
                    return MARKET_VISIBLE_DETAIL_TABS.has(detailId);
                  })
                  .map(tab => {
                  const TAB_DESC = {
                    message:  "방문자 추모 메시지를 작성하고 확인합니다.",
                    photo:    "고인의 사진을 갤러리로 감상합니다.",
                    schedule: "추모 일정과 기일을 확인합니다.",
                    guestbook:"방명록에 추모의 글을 남깁니다.",
                    service:  "봉안당 위치와 시설 안내를 확인합니다.",
                    template: "공개 추모관 화면의 양식(테마)을 고릅니다.",
                    pack:     "준비 중 — 곧 제공됩니다.",
                    video:    "준비 중 — 곧 제공됩니다.",
                    render:   "사진·음성·상황으로 이미지 복원 후 아바타 영상까지 진행합니다.",
                    avatar:   "준비 중 — 곧 제공됩니다.",
                  };
                  const TAB_MAP = {
                    message:"message", photo:"photo", schedule:"schedule",
                    guestbook:"guestbook", service:"service", pack:"pack",
                    video:"video", render:"render", avatar:"avatar", template:"template",
                  };
                  const detailId = TAB_MAP[tab.tab_id] || tab.tab_id;
                  const comingSoon = COMING_SOON_DETAIL_TABS.has(detailId);
                  // FREE·ETERNAL: API/레거시 잠금 무시하고 전 기능 표시
                  const enabled = comingSoon
                    ? false
                    : ((ownerPlanCode === "FREE" || ownerPlanCode === "ETERNAL")
                      ? true
                      : (tab.is_enabled && !tab.tier_locked));
                  return (
                    <article
                      key={tab.tab_id}
                      onClick={() => handleDetailTabChange(detailId)}
                      style={{
                        background: enabled ? "#fff" : "var(--eruso-cream-50)",
                        borderRadius:2, padding:"18px 16px",
                        boxShadow: enabled ? "0 2px 12px rgba(28,42,68,0.07)" : "none",
                        border: enabled ? "1px solid rgba(28,42,68,0.06)" : "1px dashed #e2e8f0",
                        cursor:"pointer", transition:"transform 0.15s, box-shadow 0.15s",
                        display:"flex", alignItems:"flex-start", gap:12,
                        position:"relative",
                        opacity: enabled ? 1 : 0.9,
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.transform = "translateY(-3px)";
                        e.currentTarget.style.boxShadow = "0 8px 24px rgba(28,42,68,0.12)";
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.transform = "";
                        e.currentTarget.style.boxShadow = enabled ? "0 2px 12px rgba(28,42,68,0.07)" : "none";
                      }}
                    >
                      {(comingSoon || !enabled) && (
                        <div style={{
                          position:"absolute", top:10, right:10,
                          background: comingSoon ? "var(--eruso-gold-100,#F5E6C8)" : "var(--eruso-ink-200)",
                          borderRadius:2,
                          padding:"4px 8px", display:"flex", alignItems:"center",
                          fontSize:10, fontWeight:700,
                          color: comingSoon ? "var(--eruso-gold-700,#8B6914)" : "var(--eruso-ink-500)",
                        }}>
                          {comingSoon ? "준비중" : <Lock size={12} weight="bold" color="var(--eruso-ink-500)" aria-label="기능 제한" />}
                        </div>
                      )}
                      <div style={{
                        width:40, height:40, borderRadius:2, flexShrink:0,
                        background:"linear-gradient(135deg,rgba(28,42,68,0.08),rgba(28,42,68,0.04))",
                        display:"flex", alignItems:"center", justifyContent:"center",
                        filter: enabled ? "none" : "grayscale(0.35)",
                      }}>
                        <MemorialTabIcon tabId={tab.tab_id} size={22} muted={!enabled} />
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <h4 style={{ margin:"0 0 4px", fontSize:14, fontWeight:800, color: enabled ? "var(--eruso-navy-900)" : "var(--eruso-ink-500)" }}>
                          {comingSoon
                            ? (detailId === "pack"
                              ? "AI 추모패키지"
                              : detailId === "video"
                                ? "AI 영상"
                                : "추모 아바타")
                            : tab.label}
                        </h4>
                        <p style={{ margin:"0 0 10px", fontSize:11, color:"var(--eruso-ink-500)", lineHeight:1.5 }}>
                          {TAB_DESC[tab.tab_id] || ""}
                        </p>
                        <span style={{ fontSize:11, fontWeight:700, color: comingSoon ? "var(--eruso-ink-400)" : (enabled ? "var(--eruso-gold-600)" : "var(--eruso-ink-400)") }}>
                          {comingSoon ? "준비중" : (enabled ? "열기 →" : "화면 보기 (기능 제한)")}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

        </section>
      )}

      {/* ── BGM 배경음악 관리 (유료 · 최대 10곡) ── */}
      {activeDetailTab === "manage" && canEditMemorial && (
        <DetailTabShell
          eyebrow="MEMORIAL BGM"
          title="추모관 배경음악"
          help="고인 영상·음성과 배경음악을 관리합니다. 배경음악은 최대 10곡입니다."
        >
          <DetailTabSection title="고인 영상·음성">
            <div style={{ display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                onClick={() => setShowDeceasedMediaModal(true)}
                style={detailTabFullBtnStyle}
              >
                업로드
              </button>
            </div>
          </DetailTabSection>

          <DetailTabSection title={`배경음악 (${bgmTracks.length}/10)`}>
          <div className="memorial-bgm">
          {bgmMusicLocked && (
            <p className="memorial-bgm__lock">요금제에서 배경음악을 사용할 수 없습니다.</p>
          )}

          <table className="memorial-bgm__table">
            <tbody>
              <tr>
                <th scope="row">자동재생</th>
                <td>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={bgmAutoplay}
                      onChange={(e) => setBgmAutoplay(e.target.checked)}
                      style={{ width: 16, height: 16, margin: 0, accentColor: "var(--navy)" }}
                    />
                    <span>{bgmAutoplay ? "켜짐" : "꺼짐"}</span>
                  </label>
                </td>
              </tr>
              <tr>
                <th scope="row">볼륨</th>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <input
                      type="range"
                      className="bgm-volume-slider"
                      min={0}
                      max={100}
                      step={1}
                      value={bgmVolume}
                      onChange={(e) => setBgmVolume(Math.max(0, Math.min(100, Number(e.target.value))))}
                      aria-label="볼륨"
                      style={{ flex: 1, height: 24, margin: 0, padding: 0, cursor: "pointer" }}
                    />
                    <span style={{ minWidth: 40, textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>
                      {bgmVolume}%
                    </span>
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">재생 방식</th>
                <td>
                  <div className="memorial-bgm__modes" role="radiogroup" aria-label="재생 방식">
                    {[
                      { value: "sequential", label: "순차" },
                      { value: "random", label: "랜덤" },
                      { value: "selected", label: "선택" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={bgmPlaybackMode === opt.value}
                        className={bgmPlaybackMode === opt.value ? "is-on" : ""}
                        onClick={() => setBgmPlaybackMode(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="memorial-bgm__actions">
            <button type="button" className="memorial-bgm__btn memorial-bgm__btn--primary" onClick={handleBgmSaveSettings}>
              설정 저장
            </button>
            {bgmTracks.length > 0 && (
              <button type="button" className="memorial-bgm__btn memorial-bgm__btn--danger" onClick={handleBgmDelete}>
                전체 삭제
              </button>
            )}
          </div>

          {bgmTracks.length > 0 ? (
            <div className="memorial-bgm__tracks" data-bgm-preview-list>
              {bgmTracks.map((tr, idx) => (
                <div key={tr.id} className="memorial-bgm__track">
                  <span className="memorial-bgm__no">{idx + 1}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="memorial-bgm__title">
                      {tr.title || `곡 ${idx + 1}`}
                      {Number(bgmSelectedTrackId) === Number(tr.id) && bgmPlaybackMode === "selected" && (
                        <span className="is-pick">선택됨</span>
                      )}
                    </div>
                    <audio
                      controls
                      preload="none"
                      aria-label={tr.title || `곡 ${idx + 1}`}
                      src={getBackendAssetUrl(tr.file_url)}
                      onPlay={(e) => {
                        const root = e.currentTarget.closest("[data-bgm-preview-list]");
                        if (!root) return;
                        root.querySelectorAll("audio").forEach((el) => {
                          if (el !== e.currentTarget) {
                            try { el.pause(); } catch {}
                          }
                        });
                      }}
                    />
                  </div>
                  <div className="memorial-bgm__track-btns">
                    {bgmPlaybackMode === "selected" && (
                      <button type="button" className="memorial-bgm__btn memorial-bgm__btn--ghost" onClick={() => setBgmSelectedTrackId(tr.id)}>
                        선택
                      </button>
                    )}
                    <button type="button" className="memorial-bgm__btn memorial-bgm__btn--danger" onClick={() => handleBgmDeleteTrack(tr.id)}>
                      삭제
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="memorial-bgm__empty">등록된 곡이 없습니다.</div>
          )}

          <div className="memorial-bgm__add">
            <label>
              <span>제목</span>
              <input
                type="text"
                placeholder="곡 제목"
                value={bgmTitle}
                onChange={(e) => setBgmTitle(e.target.value)}
              />
            </label>
            <input
              id="memorial-bgm-file"
              type="file"
              accept=".mp3,.wav,.ogg,.m4a,.aac,.flac,audio/*"
              multiple={false}
              onChange={(e) => {
                const files = e.target.files;
                const one = files && files.length ? files[0] : null;
                if (files && files.length > 1) {
                  setBgmMessageTone("error");
                  setBgmMessage("한 번에 한 곡만 선택해 주세요.");
                }
                setBgmFile(one);
              }}
              style={{ display: "none" }}
            />
            <div>
              <span className="memorial-bgm__file-label">
                파일 <span style={{ color: "#dc2626" }} aria-label="필수">*</span>
                {bgmFile ? ` · ${bgmFile.name}` : ""}
              </span>
              <div className="memorial-bgm__add-row">
                <button
                  type="button"
                  className="memorial-bgm__btn memorial-bgm__btn--ghost"
                  onClick={() => document.getElementById("memorial-bgm-file")?.click()}
                >
                  파일 선택
                </button>
                <button
                  type="button"
                  className="memorial-bgm__btn memorial-bgm__btn--primary"
                  onClick={handleBgmUpload}
                  disabled={bgmWorking || !bgmFile || bgmTracks.length >= 10}
                >
                  {bgmWorking ? "업로드 중…" : "곡 추가"}
                </button>
              </div>
            </div>
            {bgmMessage ? (
              <p className={`memorial-bgm__msg is-${bgmMessageTone}`}>{bgmMessage}</p>
            ) : null}
          </div>
          </div>
          </DetailTabSection>
        </DetailTabShell>
      )}


      {activeDetailTab === "manage" && isAdmin(currentUser) && (
        <DetailTabShell
          eyebrow="ADMIN EDIT"
          title="관리자 상세 정보"
          help="고인·추모관 정보와 수정 이력을 확인하고 저장합니다."
        >
          <div className="split-row" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(220px, 1fr))", gap:12 }}>
            <label style={{ display:"flex", flexDirection:"column", gap:6 }}>
              고인 성함 *
              <input value={editDeceasedName} onChange={(e) => setEditDeceasedName(e.target.value)} aria-label="고인 성함 수정" />
            </label>
            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} aria-label="추모공간명 수정" />
            <input value={editMemorialName} onChange={(e) => setEditMemorialName(e.target.value)} aria-label="표시 이름 수정" placeholder="표시 이름" />
            <input value={editDeceasedBirth} onChange={(e) => setEditDeceasedBirth(e.target.value)} aria-label="생년월일 수정" placeholder="생년월일" />
            <input value={editDeceasedDeath} onChange={(e) => setEditDeceasedDeath(e.target.value)} aria-label="기일 수정" placeholder="기일" />
          </div>
          <textarea
            className="top-gap"
            value={editDescription}
            onChange={(e) =>
              setEditDescription(applyHeroDescriptionInput(e.target.value, editDescription))
            }
            aria-label="고인 소개 수정 (공개 화면 좌측 상단)"
            placeholder="고인 소개 (공개 화면 좌측 상단, 최대 200자)"
            rows={3}
            style={{ width:"100%", marginTop:12 }}
          />
          <div style={{ fontSize:12, color:"var(--eruso-ink-400)", textAlign:"right", marginTop:4 }}>
            {editDescription.length}/{HERO_DESCRIPTION_MAX_LEN}자
          </div>
          <textarea
            value={editMiddleDescription}
            onChange={(e) => setEditMiddleDescription(e.target.value)}
            aria-label="인생 이야기 수정 (공개 화면 하단)"
            placeholder="인생 이야기 (공개 화면 하단)"
            rows={2}
            style={{ width:"100%", marginTop:12 }}
          />
          <div style={{ display:"flex", gap:10, marginTop:12, flexWrap:"wrap" }}>
            <button className="primary-button" onClick={handleSaveMemorialInfo} disabled={infoSaving}>
              {infoSaving ? "저장 중..." : "추모관 정보 저장"}
            </button>
            <button className="secondary-button" onClick={handleAuthenticatedUpdate}>대장 수정 저장</button>
          </div>

          <div className="table-shell top-gap">
            <table className="room-table">
              <caption className="visually-hidden">수정 이력</caption>
              <thead>
                <tr>
                  <th>변경시간</th>
                  <th>인증 ID</th>
                  <th>정보구분</th>
                  <th>컬럼명</th>
                  <th>변경 전</th>
                  <th>변경 후</th>
                </tr>
              </thead>
              <tbody>
                {changeLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{log.changed_at?.replace("T", " ").slice(0, 19)}</td>
                    <td>{log.actor_user_id}</td>
                    <td>{log.section_name || "상세정보"}</td>
                    <td>{log.column_name}</td>
                    <td>{log.previous_value}</td>
                    <td>{log.new_value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {changeLogs.length === 0 && <p className="status-text">등록된 수정이력이 없습니다.</p>}
          {smsNotifications.length > 0 && (
            <div className="table-shell top-gap">
              <table className="room-table">
                <caption className="visually-hidden">SMS 알림 예약</caption>
                <thead>
                  <tr>
                    <th>SMS 예약시간</th>
                    <th>수신 사용자</th>
                    <th>변경건수</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {smsNotifications.map((item) => (
                    <tr key={item.id}>
                      <td>{item.scheduled_at?.replace("T", " ").slice(0, 19)}</td>
                      <td>{item.recipient_user_id}</td>
                      <td>{item.change_count}</td>
                      <td>{item.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailTabShell>
      )}

      {activeDetailTab === "message" && (
        canUseContentTab("message") ? (
      <DetailTabShell
        eyebrow="VISITOR MESSAGE"
        title="방문객 추모 메시지"
        help="음성·키보드로 추모 메시지를 남기고 NLP로 감정을 분석합니다."
      >
        <div className="kiosk-layout">
          <div className="kiosk-input-area">
            <textarea className="kiosk-textarea" value={visitorMessage} onChange={(e) => setVisitorMessage(e.target.value)} />
            <div className="kiosk-actions">
              <button className={isListening ? "danger-button" : "primary-button"} onClick={handleVoiceInput}>{isListening ? "음성 입력 중지" : "마이크로 말하기"}</button>
              <select value={speechRate} onChange={(e) => setSpeechRate(e.target.value)}>
                <option value="slow">느린 발화</option>
                <option value="normal">보통 발화</option>
                <option value="unclear">불명확한 발화</option>
              </select>
              <button className="secondary-button" onClick={handleVisitorAnalyze}>음성 보정 + NLP 분석</button>
              <button className="primary-button" onClick={handleVisitorMessageSave}>메시지 저장</button>
            </div>
            {micHelp && <p className="status-text">{micHelp}</p>}
          </div>

          <div className="virtual-keyboard" aria-label="화상 키보드">
            <div className="keyboard-heading">
              <strong>연관검색어</strong>
              <button className="secondary-button small-button" onClick={refreshRelatedKeywords}>랜덤</button>
            </div>
            <div className="keyboard-row">
              {relatedKeywords.map((key) => <button className="keyboard-key" key={key} onClick={() => appendKeyboardText(key)}>{key}</button>)}
            </div>
            <div className="keyboard-row">
              <button className="keyboard-key wide" onClick={() => appendKeyboardText(" ")}>띄어쓰기</button>
              <button className="keyboard-key wide" onClick={handleBackspace}>지우기</button>
              <button className="keyboard-key wide danger-key" onClick={() => setVisitorMessage("")}>전체삭제</button>
            </div>
          </div>
        </div>
        {featureError && <p className="error-text">{featureError}</p>}
        {(voiceResult || nlpResult) && (
          <div className="analysis-grid">
            {voiceResult && <ResultBox title="남녀노소 적응형 음성인식 결과" lines={[`보정 문장: ${voiceResult.normalized_text}`, `화자: ${voiceResult.speaker_profile || "auto"}`, `신뢰도: ${Math.round(voiceResult.confidence * 100)}%`, voiceResult.model_used ? `모델: ${voiceResult.model_used}` : null].filter(Boolean)} />}
            {nlpResult && <ResultBox title="자연어 이해(NLP) 결과" lines={[`감정: ${nlpResult.emotion}`, `키워드: ${nlpResult.keywords.join(", ") || "없음"}`, nlpResult.summary]} />}
          </div>
        )}

        <MessageListPanel
          room={room}
          visitorMessage={visitorMessage}
          changeLogs={changeLogs}
          onMoveTab={handleDetailTabChange}
        />
      </DetailTabShell>
        ) : (
          <FeatureBlockedPanel
            title="추모 메시지"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}

      {activeDetailTab === "guestbook" && (
        canUseContentTab("guestbook") ? (
        <GuestbookPanel roomId={room?.id} />
        ) : (
          <FeatureBlockedPanel
            title="방명록"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}

      {activeDetailTab === "guide" && (
        canUseContentTab("guide") ? (
        <DetailTabShell
          eyebrow="GUIDE"
          title="기억 안내"
          help={`${room?.title || room?.deceased?.name || "추모관"} · 등록된 기억으로만 답합니다. 근거가 없으면 지어내지 않습니다.`}
        >
          <MemorialGuidePanel
            roomId={room?.id}
            roomTitle={room?.title || room?.deceased?.name || ""}
            embedded
          />
        </DetailTabShell>
        ) : (
          <FeatureBlockedPanel
            title="기억 안내"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}

      {activeDetailTab === "funeral_notice" && (
        canUseContentTab("funeral_notice") ? (
        <FuneralNoticePanel
          roomId={room?.id}
          roomTitle={room?.title || room?.deceased?.name || ""}
        />
        ) : (
          <FeatureBlockedPanel
            title="부고장"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}

      {activeDetailTab === "bg_video" && (
        canUseContentTab("bg_video") ? (
        <DetailTabShell
          eyebrow="BACKGROUND VIDEO"
          title="배경영상 등록"
          help={<>
                휴대폰·카메라 영상도 그대로 올려 주세요. 서버가 <strong style={{ color:"#1F3556" }}>앞 15초만 잘라 20MB 이하로 자동 압축</strong>합니다.
                {" "}(원본 최대 100MB · 5분) 요금제 한도: <strong style={{ color:"#1F3556" }}>{bgVideoUsed}/{bgVideoLimit}컷</strong>
                {bgVideoLimit === 1
                  ? " · 새 업로드 시 기존 영상을 교체합니다."
                  : " · 여러 컷을 보관하고, 「공개 재생으로」고른 1컷만 공개화면에 나옵니다."}
              </>}
          maxWidth={720}
        >
            <div style={{
              background:"transparent", border:"none", borderRadius:0,
              padding:0, marginBottom:0,
            }}>
              <div style={{
                display:"flex", justifyContent:"space-between", alignItems:"center",
                gap:12, marginBottom:16, paddingBottom:14,
                borderBottom:"1px solid rgba(44,62,80,0.08)",
              }}>
                <div style={{ fontSize:15, fontWeight:800, color:"#1F3556" }}>등록된 영상</div>
                <div style={{ fontSize:12, fontWeight:700, color:"#94a3b8", fontVariantNumeric:"tabular-nums" }}>
                  {bgVideoUsed}/{bgVideoLimit}컷
                </div>
              </div>

              <div style={{
                marginBottom: bgVideoTracks.length ? 14 : 16,
                padding:"10px 12px", borderRadius:2,
                background:"rgba(44,62,80,0.04)", border:"1px solid rgba(44,62,80,0.08)",
                fontSize:13, color:"#64748b", lineHeight:1.5, wordBreak:"keep-all",
              }}>
                {room?.bg_video_status === "ready" && "활성 영상 준비 완료"}
                {room?.bg_video_status === "processing" && "처리 중… 완료되면 자동 반영됩니다"}
                {room?.bg_video_status === "failed" && "처리 실패 — 다른 파일로 다시 등록해 주세요"}
                {(!room?.bg_video_status || room?.bg_video_status === "none") && (bgVideoTracks.length ? "등록된 영상 있음 (활성 없음)" : "등록된 영상 없음")}
              </div>

              {bgVideoTracks.length > 0 && (
                <div style={{ display:"flex", flexDirection:"column", gap:12, marginBottom:18 }}>
                  {bgVideoTracks.map((tr) => {
                    const isActive = !!tr.is_active && tr.status === "ready";
                    const posterSrc = tr.poster_url ? getPublicAssetUrl(tr.poster_url) : null;
                    const videoSrc = tr.file_url ? getPublicAssetUrl(tr.file_url) : null;
                    const statusText =
                      tr.status === "ready"
                        ? (isActive ? "공개 재생 중" : "보관")
                        : tr.status === "processing"
                          ? "처리 중…"
                          : tr.status === "failed"
                            ? `실패${tr.error_message ? `: ${tr.error_message}` : ""}`
                            : tr.status;
                    return (
                      <div
                        key={`bgv-card-${tr.id}`}
                        style={{
                          border: isActive ? "2px solid #1F3556" : "1px solid #e2e8f0",
                          borderRadius:2, padding:14,
                          background: isActive ? "rgba(31,53,86,0.04)" : "#fff",
                        }}
                      >
                        <div style={{
                          display:"flex", justifyContent:"space-between", alignItems:"baseline",
                          gap:10, marginBottom:12,
                        }}>
                          <div style={{ fontSize:15, fontWeight:800, color:"#1F3556", minWidth:0 }}>
                            {tr.title || `배경영상 ${tr.id}`}
                          </div>
                          <div style={{
                            flexShrink:0, fontSize:12, fontWeight:700,
                            color: isActive ? "#15803d" : "#94a3b8",
                          }}>
                            {statusText}
                            {tr.duration_sec ? ` · ${tr.duration_sec}초` : ""}
                          </div>
                        </div>

                        {tr.status === "ready" && isActive && videoSrc && (
                          <video
                            key={`bgv-play-${tr.id}-${tr.file_url}`}
                            src={videoSrc}
                            poster={posterSrc || undefined}
                            controls
                            muted
                            playsInline
                            aria-label={tr.title || "배경 영상"}
                            style={{ width:"100%", maxHeight:200, borderRadius:2, background:"#0f172a", marginBottom:12 }}
                          />
                        )}
                        {tr.status === "ready" && !isActive && (
                          <div style={{
                            width:"100%", maxHeight:140, borderRadius:2, background:"#0f172a",
                            overflow:"hidden", position:"relative", marginBottom:12,
                          }}>
                            {posterSrc ? (
                              <img
                                key={`bgv-poster-${tr.id}-${tr.poster_url}`}
                                src={posterSrc}
                                alt=""
                                style={{ width:"100%", maxHeight:140, objectFit:"cover", display:"block", opacity:0.75 }}
                              />
                            ) : (
                              <div style={{ height:88, display:"flex", alignItems:"center", justifyContent:"center", color:"#94a3b8", fontSize:12 }}>
                                보관 중
                              </div>
                            )}
                          </div>
                        )}

                        <div style={{ display:"flex", flexDirection:"column", gap:8, alignItems:"center" }}>
                          {tr.status === "ready" && !isActive && (
                            <button
                              type="button"
                              disabled={bgVideoWorking}
                              onClick={() => handleBgVideoActivate(tr.id)}
                              style={{
                                width:"100%", maxWidth:320, height:42,
                                borderRadius:2, border:"1.5px solid #1F3556",
                                background:"#fff", color:"#1F3556",
                                fontSize:14, fontWeight:700, cursor:"pointer",
                              }}
                            >
                              공개 재생으로
                            </button>
                          )}
                          {tr.status === "ready" && isActive && (
                            <div style={{
                              width:"100%", maxWidth:320, height:42,
                              borderRadius:2, border:"1.5px solid #bbf7d0",
                              background:"#f0fdf4", color:"#15803d",
                              fontSize:14, fontWeight:700,
                              display:"flex", alignItems:"center", justifyContent:"center",
                            }}>
                              공개 재생 중
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={bgVideoWorking}
                            onClick={() => handleBgVideoTrackDelete(tr.id)}
                            style={{
                              width:"100%", maxWidth:320, height:42,
                              borderRadius:2, border:"1.5px solid #fecaca",
                              background:"#fff", color:"#dc2626",
                              fontSize:14, fontWeight:700, cursor:"pointer",
                            }}
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{
                paddingTop:16, borderTop:"1px solid rgba(44,62,80,0.08)",
                display:"flex", flexDirection:"column", gap:10, alignItems:"center",
              }}>
                <div style={{ width:"100%", maxWidth:320 }}>
                  <div style={{
                    fontSize:12, fontWeight:700, color:"#64748b", marginBottom:6, textAlign:"left",
                  }}>
                    영상 파일{" "}
                    <span style={{ color:"#dc2626", fontWeight:800 }} aria-label="필수">*</span>
                  </div>
                  <input
                    ref={bgVideoInputRef}
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,video/*"
                    style={{ display:"none" }}
                    onChange={handleBgVideoUpload}
                  />
                  <button
                    type="button"
                    disabled={bgVideoWorking || (bgVideoLimit > 1 && bgVideoUsed >= bgVideoLimit)}
                    onClick={() => bgVideoInputRef.current?.click()}
                    style={{
                      width:"100%", height:44, borderRadius:2, border:"none",
                      cursor: (bgVideoWorking || (bgVideoLimit > 1 && bgVideoUsed >= bgVideoLimit)) ? "not-allowed" : "pointer",
                      background:"var(--eruso-navy-900,#1F3556)", color:"#fff",
                      fontSize:14, fontWeight:700,
                      opacity: (bgVideoWorking || (bgVideoLimit > 1 && bgVideoUsed >= bgVideoLimit)) ? 0.55 : 1,
                    }}
                  >
                    {bgVideoWorking
                      ? "처리 중…"
                      : bgVideoLimit === 1
                        ? (bgVideoUsed >= 1 ? "배경영상 변경" : "배경영상 등록")
                        : (bgVideoUsed >= bgVideoLimit ? `한도 도달 (${bgVideoLimit}컷)` : "영상 추가")}
                  </button>
                </div>
                {bgVideoTracks.length > 1 && (
                  <button
                    type="button"
                    disabled={bgVideoWorking}
                    onClick={handleBgVideoDeleteAll}
                    style={{
                      width:"100%", maxWidth:320, height:44, borderRadius:2, cursor:"pointer",
                      border:"1.5px solid #fecaca", background:"#fff", color:"#dc2626",
                      fontSize:14, fontWeight:700,
                    }}
                  >
                    전체 삭제
                  </button>
                )}
              </div>
              {bgVideoMessage && (
                <p style={{
                  marginTop:14, fontSize:13, padding:"10px 12px", borderRadius:2,
                  background: bgVideoMessage.startsWith("✅") ? "rgba(56,178,94,0.1)"
                    : bgVideoMessage.startsWith("❌") ? "rgba(229,62,62,0.1)"
                    : "rgba(44,62,80,0.06)",
                  color: bgVideoMessage.startsWith("✅") ? "#15803d"
                    : bgVideoMessage.startsWith("❌") ? "#dc2626" : "#475569",
                  textAlign:"center",
                }}>{bgVideoMessage}</p>
              )}
            </div>

            <div style={{
              background:"#fff", border:"1px solid #e2e8f0", borderRadius:2, padding:20,
            }}>
              <div style={{
                fontSize:15, fontWeight:800, color:"#1F3556", marginBottom:14,
                paddingBottom:12, borderBottom:"1px solid rgba(44,62,80,0.08)",
                wordBreak:"keep-all",
              }}>
                공개화면 배경 유형{" "}
                <span style={{ color:"#dc2626", fontWeight:800 }} aria-label="필수">*</span>
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                {[
                  { value: "image", label: "이미지" },
                  { value: "video", label: "영상", disabled: room?.bg_video_status !== "ready" },
                ].map(opt => {
                  const isSelected = bgHeroType === opt.value;
                  const disabled = !!opt.disabled || bgHeroWorking;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabled}
                      onClick={async () => {
                        if (disabled || isSelected) return;
                        setBgHeroWorking(true);
                        try {
                          await patchBgHeroType(room.id, opt.value);
                          setBgHeroType(opt.value);
                          setBgVideoMessage(`공개 화면 배경을 '${opt.label}'로 변경했습니다.`);
                        } catch (e) {
                          setBgVideoMessage("❌ " + getApiErrorMessage(e, "변경에 실패했습니다."));
                        } finally {
                          setBgHeroWorking(false);
                        }
                      }}
                      style={{
                        padding:"14px 12px", borderRadius:2,
                        cursor: disabled ? "not-allowed" : "pointer",
                        border: isSelected ? "2px solid #1F3556" : "1.5px solid #e2e8f0",
                        background: isSelected ? "rgba(31,53,86,0.08)" : "#fff",
                        opacity: disabled ? 0.5 : 1,
                        fontWeight: 700, fontSize:14, textAlign:"center",
                        color: "#1F3556", width:"100%",
                      }}
                    >
                      <span style={{ display:"block", fontSize:11, color: isSelected ? "#1F3556" : "#9CA3AF", marginBottom:4 }}>
                        {isSelected ? "✓ 선택됨" : (disabled ? "사용 불가" : "선택")}
                      </span>
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
        </DetailTabShell>
        ) : (
          <FeatureBlockedPanel
            title="배경영상"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}

      {activeDetailTab === "template" && (
        canUseContentTab("template") ? (
        <DetailTabShell
          eyebrow="STEP 02 · TEMPLATE"
          title="추모관 양식 선택"
          help="전통·자연·계절·밤하늘까지, 다양한 컨셉의 양식을 준비했습니다. 고인의 결에 가장 가까운 모습을 골라 주세요."
          maxWidth={1120}
        >
          <MemorialTemplatePicker
            templateOptions={templateOptions}
            currentTemplate={currentTemplate}
            onSelect={handleTemplateChange}
            onApply={handleTemplateApply}
          />
        </DetailTabShell>
        ) : (
          <FeatureBlockedPanel
            title="추모관 템플릿"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}
      {activeDetailTab === "schedule" && (
        canUseContentTab("schedule") ? (
        <DetailTabShell
          eyebrow="MEMORIAL SCHEDULE"
          title="추모일정 관리"
          help="추모 일정을 등록·수정하고 전용 페이지에서도 관리할 수 있습니다."
          maxWidth={1100}
        >
          <DetailTabSection
            title="일정"
            right={
              <a href={`/memorial/${room?.id}/schedule`}
                style={{padding:"8px 16px",background:"#1F3556",color:"#fff",borderRadius:0,fontSize:13,fontWeight:700,textDecoration:"none"}}>
                전용 페이지 →
              </a>
            }
          >
            <MemorialScheduleWorkspace
              room={room}
              currentUserId={currentUserId}
              currentUserRole={currentUserRole}
            />
          </DetailTabSection>
        </DetailTabShell>
        ) : (
          <FeatureBlockedPanel
            title="추모 일정"
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}

      {COMING_SOON_DETAIL_TABS.has(activeDetailTab) && (
        <ComingSoonPanel
          title={
            activeDetailTab === "pack"
              ? "AI 추모패키지"
              : activeDetailTab === "video"
                ? "AI 영상"
                : "추모 아바타"
          }
        />
      )}

      {["photo", "service", "pack", "video", "lists", "render", "avatar"].includes(activeDetailTab) &&
        !COMING_SOON_DETAIL_TABS.has(activeDetailTab) && (
        !DETAIL_TAB_TO_PERMISSION[activeDetailTab] || canUseContentTab(activeDetailTab) ? (
      <>
        {activeDetailTab === "photo" && (
          <PhotoAlbumPanel
            room={room}
            galleryPhotos={galleryPhotos}
            imageUrl={imageUrl}
            setImageUrl={setImageUrl}
            currentUserId={currentUserId}
            canUseAiRestore={canUseAiRestore}
            restoreTarget={restoreTarget}
            setRestoreTarget={setRestoreTarget}
            onRegisterImageUrl={handleRegisterImageUrl}
            onGoToAiRestore={() => handleDetailTabChange("render")}
            fetchData={fetchData}
            getImageSrc={getImageSrc}
            canManage={canManagePhotos}
          />
        )}

        {["service", "pack", "video", "lists", "render", "avatar"].includes(activeDetailTab) && (
        <DetailTabShell
          eyebrow={aiPanelMeta[0]}
          title={aiPanelMeta[1]}
          help={
            activeDetailTab === "service"
              ? "추모 장소·교통·안내 문구를 설정합니다."
              : activeDetailTab === "lists"
                ? "추모관에 등록된 자료를 한곳에서 조회합니다."
                : activeDetailTab === "render"
                  ? "오래된 사진을 AI로 복원하고 렌더링합니다."
                  : undefined
          }
          maxWidth={1100}
        >
          <div className="panel" style={{ background: "transparent", border: "none", boxShadow: "none", borderRadius: 0, padding: 0 }}>
          {activeDetailTab === "service" ? (
            <LocationContentWorkspace
              placeKeyword={placeKeyword}
              setPlaceKeyword={setPlaceKeyword}
              placeCategory={placeCategory}
              setPlaceCategory={setPlaceCategory}
              placeResults={placeResults}
              placeName={placeName}
              setPlaceName={setPlaceName}
              address={address}
              setAddress={setAddress}
              transportMode={transportMode}
              setTransportMode={setTransportMode}
              locationResult={locationResult}
              handlePlaceSearch={handlePlaceSearch}
              handleLocationGuide={handleLocationGuide}
              memories={memories}
              setMemories={setMemories}
              tone={tone}
              setTone={setTone}
              contentType={contentType}
              setContentType={setContentType}
              handleContentGenerate={handleContentGenerate}
              contentResult={contentResult}
            />
          ) : activeDetailTab === "pack" ? (
            <ContentPackWorkspace
              roomTitle={room?.title || "고인"}
              memories={memories}
              setMemories={setMemories}
              mood={contentPackMood}
              setMood={setContentPackMood}
              photos={contentPackPhotos}
              setPhotos={setContentPackPhotos}
              photoPreviews={contentPackPhotoPreviews}
              result={contentPackResult}
              working={contentPackWorking}
              message={contentPackMessage}
              onGenerate={handleContentPackGenerate}
              onReset={() => {
                setContentPackResult(null);
                setContentPackMessage("");
                setMemories("");
                setContentPackPhotos([]);
                setMusicgenResult(null);
              }}
              onGoToVideo={() => {
                handleDetailTabChange("video");
              }}
              onGoToRender={() => {
                handleDetailTabChange("render");
              }}
              onGoToAvatar={() => {
                handleDetailTabChange("avatar");
              }}
              musicgenResult={musicgenResult}
              musicgenWorking={musicgenWorking}
              onMusicGen={handleMusicGen}
            />
          ) : activeDetailTab === "video" ? (
            <AiVideoWorkspace
              room={room}
              asset={aiVideoAsset}
              loading={aiVideoLoading}
              working={aiVideoWorking}
              error={aiVideoError}
              onGenerate={handleGenerateAiVideo}
              onRefresh={fetchAiVideoAsset}
              onGoToRender={() => handleDetailTabChange("render")}
              onGoToAvatar={() => handleDetailTabChange("avatar")}
              packNarration={contentPackResult?.poem_lines?.join(" ") || ""}
            />
          ) : activeDetailTab === "lists" ? (
            <MemorialListHubWorkspace
              room={room}
              currentUserId={currentUserId}
              currentUserRole={currentUserRole}
              visitorMessage={visitorMessage}
              changeLogs={changeLogs}
              smsNotifications={smsNotifications}
              restorationAssets={restorationAssets}
              aiVideoAsset={aiVideoAsset}
              templateOptions={templateOptions}
              onMoveTab={handleDetailTabChange}
            />
          ) : (
          <div className="feature-stack">
            {activeDetailTab === "service" && <article className="feature-panel">
              <h3>위치 안내</h3>
              <div style={{display:"grid",gap:8,marginBottom:10}}>
                <input placeholder="장소명" value={placeName} onChange={(e) => setPlaceName(e.target.value)}
                  style={{padding:"10px 14px",border:"1.5px solid var(--line)",borderRadius:"var(--radius)",fontSize:14}} />
                <input placeholder="주소" value={address} onChange={(e) => setAddress(e.target.value)}
                  style={{padding:"10px 14px",border:"1.5px solid var(--line)",borderRadius:"var(--radius)",fontSize:14}} />
              </div>
              <select value={transportMode} onChange={(e) => setTransportMode(e.target.value)}
                style={{padding:"8px 12px",border:"1.5px solid var(--line)",borderRadius:"var(--radius)",fontSize:13,marginBottom:8,width:"100%"}}>
                <option value="public">🚇 대중교통</option>
                <option value="car">🚗 자가용</option>
                <option value="walk">🚶 도보</option>
              </select>
              <button className="secondary-button" onClick={handleLocationGuide} style={{marginBottom:14}}>방문 안내 생성</button>
              {locationResult && <ResultBox lines={[`장소: ${locationResult.place_name}`, `주소: ${locationResult.address}`, ...locationResult.guidance_steps]} />}
              {/* 카카오 지도 */}
              {(placeName || address) && (
                <div style={{marginTop:16}}>
                  <p style={{fontSize:12,fontWeight:700,color:"var(--text-muted)",marginBottom:8,letterSpacing:"0.06em"}}>
                    📍 지도 보기
                  </p>
                  <KakaoMapView
                    placeName={placeName}
                    address={address}
                    height="260px"
                  />
                </div>
              )}
            </article>}

            {activeDetailTab === "service" && <article className="feature-panel">
              <h3>AI 기반 추모 콘텐츠 생성</h3>
              <textarea value={memories} onChange={(e) => setMemories(e.target.value)} />
              <div className="split-row">
                <select value={tone} onChange={(e) => setTone(e.target.value)}>
                  <option value="warm">따뜻함</option>
                  <option value="calm">차분함</option>
                  <option value="formal">정중함</option>
                </select>
                <select value={contentType} onChange={(e) => setContentType(e.target.value)}>
                  <option value="message">추모 메시지</option>
                  <option value="album">추모 앨범 문구</option>
                  <option value="video">추모 영상 스크립트</option>
                </select>
              </div>
              <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                <button className="primary-button" onClick={handleContentGenerate}>콘텐츠 생성</button>
                <a href={`/memorial/${room?.id}/ai-content`}
                  style={{padding:"10px 18px",background:"var(--gold)",color:"#fff",borderRadius:"var(--radius)",fontSize:13,fontWeight:700,textDecoration:"none"}}>
                  🤖 위자드로 생성 →
                </a>
              </div>
              {contentResult && <ResultBox title={contentResult.headline || "AI 추모 콘텐츠"} lines={[contentResult.draft, `추천 자료: ${contentResult.recommended_assets.join(", ")}`]} />}
            </article>}

            {["render", "avatar"].includes(activeDetailTab) && <>
              {/* ── 현황 배너 ── */}
              <div style={{
                background:"rgba(44,62,80,0.05)", border:"1.5px solid rgba(44,62,80,0.15)",
                borderRadius:2, padding:"12px 16px", marginBottom:12,
                display:"flex", gap:10, alignItems:"flex-start",
              }}>
                <span style={{ fontSize:18, flexShrink:0 }}>
                  {activeDetailTab === "render" ? "🖼️" : "🤖"}
                </span>
                <div style={{ fontSize:13, color:"#555", lineHeight:1.7 }}>
                  <strong style={{ color:"var(--navy,#2C3E50)", display:"block", marginBottom:4 }}>
                    {activeDetailTab === "render" ? "AI 복원 — 현재 상태" : "추모 아바타 — 현재 상태"}
                  </strong>
                  {activeDetailTab === "render" ? (
                    <ul style={{ margin:"0 0 0 16px", padding:0 }}>
                      <li><strong>사진복원 → 자료등록 → 이미지 생성 → 아바타 영상</strong></li>
                      <li>사진·음성·상황설명을 분석해 복원 사진·배경·음성이 나타나도록 구성</li>
                      <li>이미지 생성 후 아바타 탭에서 영상 제작</li>
                    </ul>
                  ) : (
                    <ul style={{ margin:"0 0 0 16px", padding:0 }}>
                      <li><strong>사진 + 음성 샘플 → SadTalker 립싱크 영상</strong>: 설정 완료</li>
                      <li>음성 파일 업로드 → Web Audio API로 길이 자동 감지</li>
                      <li>동의 체크박스 → 사진/음성 수 확인 → 생성 버튼 활성화</li>
                      <li>⚠️ GPU 미지원 환경: CPU 모드로 2~10분 소요</li>
                    </ul>
                  )}
                </div>
              </div>
              <div style={{ marginTop:8, display:"flex", gap:8, flexWrap:"wrap" }}>
                <button
                  onClick={() => handleDetailTabChange("photo")}
                  style={{
                    padding:"7px 14px", fontSize:12, fontWeight:700,
                    background:"none", color:"var(--navy)",
                    border:"1.5px solid rgba(44,62,80,0.25)", borderRadius:2,
                    cursor:"pointer",
                  }}
                >
                  ← 대표사진으로
                </button>
                {activeDetailTab === "render" && (
                  <button
                    onClick={() => handleDetailTabChange("avatar")}
                    style={{
                      padding:"7px 14px", fontSize:12, fontWeight:700,
                      background:"var(--eruso-lavender-500)", color:"#fff",
                      border:"none", borderRadius:2, cursor:"pointer",
                    }}
                  >
                    🤖 추모 아바타로 →
                  </button>
                )}
              </div>
            </>}

            {activeDetailTab === "render" && (
              canUseAiRestore ? (
                <AiRestoreWorkflowPanel
                  galleryPhotos={galleryPhotos}
                  onRefresh={fetchData}
                  photos={renderPhotos}
                  photoPreviews={renderPhotoPreviews}
                  onPhotosChange={(files) => {
                    setRenderPhotos(files);
                    setRenderPhotoCount(files.length);
                  }}
                  audio={restorationAudio}
                  onAudioChange={setRestorationAudio}
                  voiceSampleSeconds={voiceSampleSeconds}
                  onVoiceSecondsChange={setVoiceSampleSeconds}
                  concept={renderConcept}
                  onConceptChange={setRenderConcept}
                  situation={avatarSituation}
                  onSituationChange={setAvatarSituation}
                  scriptText={avatarScriptText}
                  onScriptChange={setAvatarScriptText}
                  photoCount={renderPhotoCount}
                  onPhotoCountChange={setRenderPhotoCount}
                  consent={renderConsent}
                  onConsentChange={setRenderConsent}
                  working={renderWorking}
                  message={renderMessage}
                  result={renderResult}
                  onGenerateImage={handleRestorationGenerate}
                  onGoToAvatar={() => handleDetailTabChange("avatar")}
                  onGoToPhoto={() => handleDetailTabChange("photo")}
                  FullBodyRender={FullBodyRender}
                  RestorationAssetHistory={RestorationAssetHistory}
                  restorationAssets={restorationAssets}
                  currentUser={currentUser}
                  currentUserRole={currentUserRole}
                  fetchData={fetchData}
                />
              ) : (
                <article className="feature-panel">
                  <h3>AI 복원</h3>
                  <p style={{ color: "#888", fontSize: 14 }}>
                    이 추모관에서는 AI 복원 권한이 없습니다. 관리자 권한 설정에서 <strong>AI 복원</strong>을 노출해 주세요.
                  </p>
                </article>
              )
            )}

            {activeDetailTab === "avatar" && <article className="feature-panel restoration-panel">
              <div className="feature-title-row">
                <h3>🤖 영상형 추모 아바타 생성</h3>
                <HelpDisclosure title="추모 아바타 도움말">
                  <p>사진, 음성, 생전 기록을 입력해 가족 검수용 영상형 추모 아바타 산출물을 생성합니다.</p>
                  <TargetAvatarArchitecture />
                </HelpDisclosure>
              </div>
              <div className="avatar-stage-grid compact">
                <article>
                  <strong>공간 일관성</strong>
                  <span>디퓨전 프레임 생성 시 얼굴, 의상, 배경 구조 고정</span>
                </article>
                <article>
                  <strong>3DGS</strong>
                  <span>다중 참고 이미지를 3D Gaussian Splatting 장면으로 재구성</span>
                </article>
                <article>
                  <strong>전체 움직임</strong>
                  <span>입모양뿐 아니라 고개, 어깨, 상체 호흡감까지 적용</span>
                </article>
                <article>
                  <strong>표시 의무</strong>
                  <span>AI 생성 콘텐츠 라벨 및 가족 동의</span>
                </article>
              </div>
              <div className="asset-upload-grid">
                <label className="file-input">
                  <span>
                    고인 사진 선택
                    {restorationPhotos.length > 0 && (
                      <strong style={{
                        marginLeft:6, fontSize:11, fontWeight:700,
                        background:"var(--gold,#C9A961)", color:"#fff",
                        borderRadius:2, padding:"1px 7px",
                      }}>
                        {restorationPhotos.length}장
                      </strong>
                    )}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setRestorationPhotos(files);
                      setRestorationPhotoCount(files.length);
                    }}
                  />
                </label>
{activeDetailTab === "avatar" && (
                <label className="file-input">
                  <span>
                    음성 녹음 파일 선택
                    {restorationAudio && (
                      <strong style={{
                        marginLeft:6, fontSize:11, fontWeight:700,
                        background:"var(--navy,#2C3E50)", color:"#fff",
                        borderRadius:2, padding:"1px 7px",
                      }}>
                        1개
                      </strong>
                    )}
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setRestorationAudio(file);
                      if (file) {
                        const url = URL.createObjectURL(file);
                        const audio = new Audio(url);
                        audio.addEventListener("loadedmetadata", () => {
                          const secs = Math.floor(audio.duration);
                          setVoiceSampleSeconds(isFinite(secs) ? Math.max(1, secs) : 1);
                          URL.revokeObjectURL(url);
                        });
                        audio.addEventListener("error", () => {
                          setVoiceSampleSeconds(1);
                          URL.revokeObjectURL(url);
                        });
                      } else {
                        setVoiceSampleSeconds(0);
                      }
                    }}
                  />
                </label>
)}
              </div>
              {(restorationPhotos.length > 0 || restorationAudio) && (
                <div className="asset-preview-panel">
                  {restorationPhotos.length > 0 && (
                    <div className="asset-thumb-grid">
                      {restorationPhotos.map((photo, index) => (
                        <figure key={`${photo.name}-${index}`}>
                          <img src={restorationPhotoPreviews[index]} alt={photo.name} />
                          <figcaption>{photo.name}</figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                  {restorationAudio && (
                    <div className="audio-preview" style={{
                      display:"flex", alignItems:"center", gap:10,
                      background:"rgba(44,62,80,0.06)", borderRadius:"var(--radius-md)",
                      padding:"10px 14px"
                    }}>
                      <span style={{fontSize:20}}>🎙️</span>
                      <div>
                        <strong style={{display:"block",fontSize:13,color:"var(--navy)"}}>음성 샘플 로드됨</strong>
                        <span style={{fontSize:12,color:"var(--text-muted)"}}>{restorationAudio.name}</span>
                        {Number(voiceSampleSeconds) > 0 && (
                          <span style={{
                            marginLeft:8, fontSize:12, fontWeight:700,
                            color:"var(--gold)",
                            background:"rgba(201,169,97,0.12)",
                            padding:"2px 8px", borderRadius:2
                          }}>
                            {voiceSampleSeconds}초
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <label>
                <span className="field-label">성격, 말투, 추억, 주요 사건</span>
                <textarea
                  value={restorationConcept}
                  onChange={(e) => setRestorationConcept(e.target.value)}
                  placeholder="예: 전라도 사투리를 조금 쓰셨고, 손주에게는 늘 존댓말로 다정하게 말씀하셨습니다. 바닷가 가족 여행을 가장 좋아하셨습니다."
                />
              </label>
              {activeDetailTab === "avatar" && <label>
                <span className="field-label">상황 설명</span>
                <textarea
                  value={avatarSituation}
                  onChange={(e) => setAvatarSituation(e.target.value)}
                  placeholder="예: 산길에서 가족들에게 따뜻하게 안부를 전하는 상황"
                />
              </label>}
              {activeDetailTab === "avatar" && (
                <div className="split-row">
                  <label>
                    <span className="field-label">장면 선택</span>
                    <select value={avatarSceneType} onChange={(e) => {
                      const nextScene = e.target.value;
                      setAvatarSceneType(nextScene);
                      if (nextScene === "sea") setAvatarWindLevel("medium");
                      else if (nextScene === "mountain") setAvatarWindLevel("gentle");
                      else setAvatarWindLevel("light");
                    }}>
                      <option value="mountain">산/숲 — 산들바람, 머리카락·옷깃 자연 흔들림</option>
                      <option value="sea">바다/해변 — 바닷바람, 머리카락·옷깃 더 분명한 움직임</option>
                      <option value="indoor">실내/추모관 — 안정적이고 미세한 움직임</option>
                    </select>
                  </label>
                  <label>
                    <span className="field-label">머리카락·옷깃 바람감</span>
                    <select value={avatarWindLevel} onChange={(e) => setAvatarWindLevel(e.target.value)}>
                      <option value="none">없음</option>
                      <option value="light">약하게</option>
                      <option value="gentle">자연스럽게</option>
                      <option value="medium">조금 더 강하게</option>
                      <option value="strong">강하게</option>
                    </select>
                  </label>
                </div>
              )}
              {activeDetailTab === "avatar" && <label>
                <span className="field-label">영상에 사용할 멘트</span>
                <textarea
                  value={avatarScriptText}
                  onChange={(e) => setAvatarScriptText(e.target.value)}
                  placeholder="직접 넣고 싶은 말을 입력하세요. 비워두면 성격, 말투, 추억, 상황 설명을 분석해 멘트를 생성합니다."
                />
              </label>}
              <div className="split-row">
                <label>
                  <span className="field-label">사진 데이터 수</span>
                  <input type="number" min="0" value={restorationPhotoCount} onChange={(e) => setRestorationPhotoCount(e.target.value)} />
                </label>
                {activeDetailTab === "avatar" && (
                <label>
                  <span className="field-label">음성 샘플(초)</span>
                  <input
                    type="number" min="0"
                    value={voiceSampleSeconds}
                    onChange={(e) => setVoiceSampleSeconds(e.target.value)}
                    placeholder="파일 선택 시 자동 입력"
                    style={{ color: Number(voiceSampleSeconds) > 0 ? "var(--navy)" : "var(--text-muted)" }}
                  />
                </label>)}
              </div>
              <label
                className="consent-row"
                style={{
                  display: "flex", alignItems: "flex-start", gap: 12,
                  padding: "14px 18px",
                  borderRadius: "var(--radius-md)",
                  border: restorationConsent
                    ? "1.5px solid var(--gold)"
                    : "1.5px solid var(--danger, #e53e3e)",
                  background: restorationConsent
                    ? "rgba(201,169,97,0.08)"
                    : "rgba(229,62,62,0.05)",
                  cursor: "pointer",
                  transition: "border 0.2s, background 0.2s",
                }}
              >
                <input
                  type="checkbox"
                  checked={restorationConsent}
                  onChange={(e) => setRestorationConsent(e.target.checked)}
                  style={{ width: 18, height: 18, marginTop: 2, cursor: "pointer", accentColor: "var(--gold)" }}
                />
                <span style={{ fontSize: 14, lineHeight: 1.6, color: "var(--text-main)" }}>
                  <strong style={{ display: "block", fontSize: 13, marginBottom: 2,
                    color: restorationConsent ? "var(--gold)" : "var(--danger, #e53e3e)" }}>
                    {restorationConsent ? "✅ 동의 완료 — 생성 버튼이 활성화되었습니다" : "⚠️ 아래 항목에 동의해야 AI 생성이 가능합니다"}
                  </strong>
                  유가족 동의, AI 생성 표시, 가족 검수 절차를 확인했습니다.
                </span>
              </label>
              <button
                className="primary-button"
                onClick={handleAvatarGenerate}
                disabled={restorationWorking || !restorationConsent}
                title={!restorationConsent ? "유가족 동의 체크박스를 먼저 확인해 주세요" : ""}
                style={!restorationConsent ? { opacity: 0.5, cursor: "not-allowed" } : {}}
              >
                {restorationWorking ? "생성 중..." : "추모 아바타 생성"}
              </button>
              {activeDetailTab === "avatar" && restorationWorking && (
                <div className="avatar-progress-box">
                  <div className="avatar-progress-head">
                    <strong>추모 아바타 생성 중</strong>
                    <span>{avatarProgress}%</span>
                  </div>
                  <div className="avatar-progress-track">
                    <div
                      className="avatar-progress-fill"
                      style={{ width: `${avatarProgress}%` }}
                    />
                  </div>
                  <p>{avatarProgressText}</p>
                </div>
              )}
              {restorationMessage && (
                <p
                  className="status-text"
                  style={{
                    color: restorationMessage.startsWith("⚠️")
                      ? "var(--danger, #e53e3e)"
                      : "var(--text-sub)",
                    background: restorationMessage.startsWith("⚠️")
                      ? "rgba(229,62,62,0.08)"
                      : "transparent",
                    padding: restorationMessage.startsWith("⚠️") ? "10px 14px" : "0",
                    borderRadius: "var(--radius-sm)",
                    fontWeight: restorationMessage.startsWith("⚠️") ? 600 : 400,
                  }}
                >
                  {restorationMessage}
                </p>
              )}
              {activeDetailTab === "avatar" && restorationResult && <RestorationResult data={restorationResult} />}
              {activeDetailTab === "avatar" && <div className="split-row">
                <button className="secondary-button" onClick={handleFaceRestorationGenerate}
                  disabled={restorationWorking || !restorationConsent}
                  style={!restorationConsent ? { opacity: 0.5, cursor: "not-allowed" } : {}}>
                  얼굴/표정 후보 생성
                </button>
                <button className="secondary-button" onClick={handleVoiceSynthesisGenerate}
                  disabled={restorationWorking || !restorationConsent}
                  style={!restorationConsent ? { opacity: 0.5, cursor: "not-allowed" } : {}}>
                  음성·말투 프로필 생성
                </button>
              </div>}
              {faceRestorationResult && <FaceRestorationResult data={faceRestorationResult} />}
              {voiceSynthesisResult && <VoiceSynthesisResult data={voiceSynthesisResult} />}
            </article>}
          </div>
          )}
        </div>
        </DetailTabShell>
        )}
      </>
        ) : (
          <FeatureBlockedPanel
            title={DETAIL_TABS.find((t) => t.id === activeDetailTab)?.label || "기능"}
            planLabel={permissionMeta?.planLabel}
            permissionSummary={permissionMeta?.permissionSummary}
          />
        )
      )}
      <footer className="memorial-detail-footer" style={{
        position: "relative", zIndex: 10, boxSizing: "border-box",
        padding: "40px 32px 50px", background: "var(--eruso-navy-900, #1F3556)",
        color: "rgba(245,241,232,0.55)", textAlign: "center",
        boxShadow: "0 -4px 16px rgba(0, 0, 0, 0.2)",
      }}>
        <IrusoLogo 
                  height={60} 
                  light 
                  style={{ marginBottom: 14, display: "block", margin: "0 auto 14px" }} 
                />
        
        <div className="memorial-detail-footer-meta" style={{ fontSize: 12, lineHeight: 1.6, textAlign: "center" }}>
          <div>본점주소 : 세종특별자치시 조치원읍 장안로 41, 세종창업빌 104호 | 대표 : 강동안 | 사업자등록번호 : 627-29-01241 | 대표번호 : 010-2960-8688 | 이메일 : dn5901@eruso.co.kr</div>
          <div style={{ marginTop: 8, opacity: 0.8 }}>Copyright ⓒ 2026 이루소 Online Eternal Memory 공식홈페이지 All rights reserved.</div>
        </div>
        <SiteLegalLinks variant="dark" />
        <SiteFooterGuideRow onShare={handleCopyShareUrl} />
      </footer>
      {showDeceasedMediaModal && (
        <DeceasedMediaUploadModal
          roomId={id}
          roomTitle={room?.title || room?.memorial_name || ""}
          onClose={() => setShowDeceasedMediaModal(false)}
        />
      )}
      {confirmModal}
          </main>
        );
      }


function formatDateTimeText(value) {
  if (!value) return "-";
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}


function MessageListPanel({ room, visitorMessage, changeLogs, onMoveTab }) {
  const [keyword, setKeyword] = useState("");

  const rows = [
    visitorMessage
      ? {
          id: "visitor-message-current",
          type: "대표 추모 메시지",
          content: visitorMessage,
          status: "등록됨",
          created_at: "현재 화면",
        }
      : null,
    ...(changeLogs || [])
      .filter((log) => String(log.column_name || "").includes("visitor") || String(log.section_name || "").includes("메시지"))
      .map((log) => ({
        id: `message-log-${log.id}`,
        type: log.section_name || "변경이력",
        content: log.new_value || log.previous_value || "-",
        status: log.column_name || "message",
        created_at: log.changed_at,
      })),
  ].filter(Boolean);

  const filteredRows = rows.filter((row) => {
    const target = `${row.type} ${row.content} ${row.status}`.toLowerCase();
    return target.includes(keyword.trim().toLowerCase());
  });

  return (
    <section className="panel-list-section message-list-section">
      <div className="panel-list-header">
        <div>
          <p className="eyebrow">Message List</p>
          <h3>추모 메시지 리스트 조회</h3>
          <p>{room?.title || "추모관"}에 등록된 대표 메시지와 메시지 변경 이력을 검색합니다.</p>
        </div>
        <span>{filteredRows.length}건</span>
      </div>

      <div className="panel-list-toolbar">
        <input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="메시지 내용, 상태, 구분 검색"
        />
        <button className="secondary-button small-button" type="button" onClick={() => setKeyword("")}>초기화</button>
        <button className="secondary-button small-button" type="button" onClick={() => onMoveTab?.("lists")}>전체목록</button>
      </div>

      <div className="responsive-table-shell no-page-overflow-table">
        <table className="room-table panel-list-table">
          <caption className="visually-hidden">메시지·변경 목록</caption>
          <thead>
            <tr>
              <th>구분</th>
              <th>내용</th>
              <th>상태/컬럼</th>
              <th>일시</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row) => (
              <tr key={row.id}>
                <td>{row.type}</td>
                <td className="list-cell-strong">{row.content}</td>
                <td>{row.status}</td>
                <td>{formatDateTimeText(row.created_at)}</td>
              </tr>
            ))}
            {filteredRows.length === 0 && (
              <tr>
                <td colSpan="4">검색 조건에 맞는 추모 메시지가 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PhotoListPanel({ room, restorationAssets, aiVideoAsset, changeLogs, onMoveTab }) {
  const [keyword, setKeyword] = useState("");

  const assetRows = [];
  const seen = new Set();

  const addMediaRow = ({ id, type, name, url, status, previewType, source }) => {
    if (!url) return;
    const safeUrl = String(url).trim();
    if (!safeUrl || seen.has(safeUrl)) return;
    seen.add(safeUrl);

    assetRows.push({
      id: id || `${previewType || "media"}-${assetRows.length}`,
      type: type || "미디어",
      name: name || safeUrl.split("/").pop() || "media",
      url: safeUrl,
      status: status || "등록됨",
      previewType: previewType || (safeUrl.toLowerCase().match(/\.(mp4|webm|mov)$/) ? "video" : "image"),
      source: source || "추모공간",
    });
  };

  const scanMediaFields = (value, context = {}) => {
    if (!value) return;

    if (Array.isArray(value)) {
      value.forEach((item, index) => scanMediaFields(item, { ...context, index }));
      return;
    }

    if (typeof value !== "object") return;

    Object.entries(value).forEach(([key, raw]) => {
      if (typeof raw === "string" && /(_url|url)$/i.test(key)) {
        const lower = raw.toLowerCase();
        const isVideo = lower.match(/\.(mp4|webm|mov|m4v)(\?|$)/) || key.toLowerCase().includes("video");
        const isImage = lower.match(/\.(png|jpg|jpeg|gif|webp)(\?|$)/) || key.toLowerCase().includes("image") || key.toLowerCase().includes("photo");
        const isAudio = lower.match(/\.(mp3|wav|m4a|aac)(\?|$)/) || key.toLowerCase().includes("audio") || key.toLowerCase().includes("voice");

        if (isVideo || isImage || isAudio || raw.includes("/uploads/")) {
          addMediaRow({
            id: `${context.assetId || "asset"}-${key}-${assetRows.length}`,
            type: isVideo ? "AI/업로드 영상" : isAudio ? "음성 파일" : "AI/업로드 이미지",
            name: raw.split("/").pop(),
            url: raw,
            status: context.status || "등록됨",
            previewType: isVideo ? "video" : isAudio ? "audio" : "image",
            source: context.source || context.renderType || "AI 산출물",
          });
        }
      } else if (raw && typeof raw === "object") {
        scanMediaFields(raw, context);
      }
    });
  };

  if (room?.image_url) {
    addMediaRow({
      id: "representative-photo",
      type: "대표사진",
      name: room.image_url.split("/").pop() || "대표사진",
      url: room.image_url,
      status: "등록됨",
      previewType: "image",
      source: "추모공간 기본정보",
    });
  }

  (changeLogs || []).forEach((log) => {
    const columnName = String(log.column_name || "").toLowerCase();
    if (!columnName.includes("image") && !columnName.includes("photo") && !columnName.includes("media")) return;

    [log.new_value, log.previous_value].forEach((value, index) => {
      if (!value || typeof value !== "string") return;
      if (!value.includes("/uploads/") && !value.startsWith("uploads/")) return;

      addMediaRow({
        id: `image-history-${log.id || assetRows.length}-${index}`,
        type: index === 0 ? "대표사진 변경 이력" : "이전 대표사진 이력",
        name: value.split("/").pop() || "사진 이력",
        url: value,
        status: log.changed_at ? formatDateTimeText(log.changed_at) : "변경 이력",
        previewType: value.toLowerCase().match(/\.(mp4|webm|mov|m4v)(\?|$)/) ? "video" : "image",
        source: "변경이력 보관",
      });
    });
  });

  if (aiVideoAsset?.source_image_url) {
    addMediaRow({
      id: `ai-video-source-${aiVideoAsset.id}`,
      type: "AI 영상 원본 사진",
      name: aiVideoAsset.source_image_url.split("/").pop(),
      url: aiVideoAsset.source_image_url,
      status: aiVideoAsset.generation_status || "등록됨",
      previewType: "image",
      source: "AI 영상",
    });
  }

  if (aiVideoAsset?.generated_video_url) {
    addMediaRow({
      id: `ai-video-${aiVideoAsset.id}`,
      type: "AI 추모 영상",
      name: aiVideoAsset.generated_video_url.split("/").pop(),
      url: aiVideoAsset.generated_video_url,
      status: aiVideoAsset.generation_status || "completed",
      previewType: "video",
      source: "AI 영상",
    });
  }

  if (aiVideoAsset?.generated_voice_url) {
    addMediaRow({
      id: `ai-video-voice-${aiVideoAsset.id}`,
      type: "AI 생성 음성",
      name: aiVideoAsset.generated_voice_url.split("/").pop(),
      url: aiVideoAsset.generated_voice_url,
      status: aiVideoAsset.generation_status || "completed",
      previewType: "audio",
      source: "AI 영상",
    });
  }

  (restorationAssets || []).forEach((asset) => {
    scanMediaFields(asset.result, {
      assetId: asset.id,
      status: asset.status,
      renderType: asset.render_type,
      source: asset.render_type || "AI 렌더/아바타",
    });
  });

  const filteredRows = assetRows.filter((row) => {
    const target = `${row.type} ${row.name} ${row.status} ${row.url} ${row.source}`.toLowerCase();
    return target.includes(keyword.trim().toLowerCase());
  });

  return (
    <section className="panel-list-section photo-list-section">
      <div className="panel-list-header">
        <div>
          <p className="eyebrow">Photo & Media List</p>
          <h3>등록된 사진/영상 리스트</h3>
          <p>대표사진은 최신 이미지로 교체되지만, 변경 이력·AI 렌더 이미지·아바타 영상·AI 추모 영상·생성 음성까지 하단 리스트에서 함께 확인합니다.</p>
        </div>
        <span>{filteredRows.length}건</span>
      </div>

      <div className="panel-list-toolbar">
        <input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="파일명, 유형, 상태 검색"
        />
        <button className="secondary-button small-button" type="button" onClick={() => setKeyword("")}>초기화</button>
        <button className="secondary-button small-button" type="button" onClick={() => onMoveTab?.("lists")}>전체목록</button>
      </div>

      {filteredRows.length > 0 ? (
        <div className="photo-media-list-grid expanded-media-grid">
          {filteredRows.map((item) => {
            const assetHref = getPublicAssetUrl(item.url);
            return (
              <article key={item.id} className="photo-media-list-card">
                <div className="photo-media-preview-box">
                  {item.previewType === "video" ? (
                    <video controls src={assetHref} aria-label={item.name || "영상"} />
                  ) : item.previewType === "audio" ? (
                    <div className="audio-media-placeholder">
                      <strong>Audio</strong>
                      <audio controls src={assetHref} aria-label={item.name || "음성"} />
                    </div>
                  ) : (
                    <img src={assetHref} alt={item.name} />
                  )}
                </div>
                <div>
                  <strong>{item.type}</strong>
                  <span>{item.name}</span>
                  <p>{item.status}</p>
                  <small>{item.source}</small>
                </div>
                <a className="text-link" href={assetHref} target="_blank" rel="noreferrer">원본 열기</a>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="list-empty-card">
          등록된 사진/영상 자료가 없습니다. 대표사진을 업로드하거나 AI 영상/렌더를 생성해 주세요.
        </div>
      )}
    </section>
  );
}

function getScheduleFallback(room) {
  const today = new Date();
  const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  return [
    {
      id: "fallback-1",
      title: `${room?.title || "추모관"} 정기 추모일`,
      schedule_type: "기일/추모일",
      schedule_at: nextWeek.toISOString(),
      location: "추모관 또는 가족 모임 장소",
      memo: "백엔드 일정 API 연결 전까지 화면 확인용으로 표시되는 기본 일정입니다.",
      status: "planned",
      source: "local_fallback",
    },
  ];
}

function MemorialScheduleWorkspace({ room, currentUserId, currentUserRole }) {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    title: "",
    schedule_type: "기일/추모일",
    schedule_at: "",
    location: "",
    memo: "",
  });

  const authParams = {
    room_id: room?.id,
    memorial_room_id: room?.id,
    current_user_id: currentUserId || 3,
    current_user_role: "admin",
  };

  const loadSchedules = useCallback(async () => {
    if (!room?.id) return;
    setLoading(true);
    setMessage("");
    try {
      let res;
      try {
        res = await API.get("/memorial-schedules", { params: authParams });
      } catch {
        res = await API.get(`/memorial-rooms/${room.id}/schedules`, { params: authParams });
      }
      const items = Array.isArray(res.data) ? res.data : res.data?.items || [];
      setSchedules(items.length ? items : getScheduleFallback(room));
    } catch (error) {
      console.warn("추모일정 API 미연결, fallback 일정 사용:", error);
      setSchedules(getScheduleFallback(room));
      setMessage("추모일정 API가 아직 없어서 화면 확인용 기본 일정을 표시합니다. 백엔드 연결 후 실제 목록으로 교체됩니다.");
    } finally {
      setLoading(false);
    }
  }, [room?.id, currentUserId, currentUserRole]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const handleChange = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleAddSchedule = async () => {
    if (!form.title.trim()) {
      alert("일정명을 입력해 주세요.");
      return;
    }
    if (!form.schedule_at) {
      alert("일시를 선택해 주세요.");
      return;
    }

    const payload = {
      ...form,
      room_id: room?.id,
      memorial_room_id: room?.id,
      current_user_id: currentUserId || 3,
      current_user_role: currentUserRole || "admin",
    };

    setSaving(true);
    setMessage("");
    try {
      try {
        await API.post("/memorial-schedules", payload);
        await loadSchedules();
        setMessage("추모일정이 저장되었습니다.");
      } catch {
        const localItem = {
          id: `local-${Date.now()}`,
          ...payload,
          status: "planned",
          source: "local_preview",
        };
        setSchedules((current) => [localItem, ...current]);
        setMessage("백엔드 일정 저장 API가 아직 없어 화면용 일정으로 추가했습니다. API 연결 후 DB 저장으로 전환됩니다.");
      }
      setForm({ title: "", schedule_type: "기일/추모일", schedule_at: "", location: "", memo: "" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="schedule-workspace publishing-list-shell">
      <div className="list-hero-card schedule-hero-card">
        <div>
          <p className="eyebrow">Schedule</p>
          <h3>{room?.title || "추모관"} 추모일정</h3>
          <p>기일, 가족 방문일, 추모행사, 예약 일정을 한 화면에서 등록하고 조회합니다.</p>
        </div>
        <button className="secondary-button" type="button" onClick={loadSchedules} disabled={loading}>
          {loading ? "조회 중..." : "일정 새로고침"}
        </button>
      </div>

      <div className="schedule-layout-grid">
        <article className="schedule-form-card">
          <h4>새 추모일정 등록</h4>
          <label>
            <span className="field-label">일정명</span>
            <input value={form.title} onChange={(event) => handleChange("title", event.target.value)} placeholder="예: 1주기 추모 모임" />
          </label>
          <div className="split-row">
            <label>
              <span className="field-label">구분</span>
              <select value={form.schedule_type} onChange={(event) => handleChange("schedule_type", event.target.value)}>
                <option value="기일/추모일">기일/추모일</option>
                <option value="가족 방문">가족 방문</option>
                <option value="추모 행사">추모 행사</option>
                <option value="프라이빗 부스">프라이빗 부스</option>
                <option value="기타">기타</option>
              </select>
            </label>
            <label>
              <span className="field-label">일시</span>
              <input type="datetime-local" value={form.schedule_at} onChange={(event) => handleChange("schedule_at", event.target.value)} />
            </label>
          </div>
          <label>
            <span className="field-label">장소</span>
            <input value={form.location} onChange={(event) => handleChange("location", event.target.value)} placeholder="예: 국립임실호국원, 가족 추모실" />
          </label>
          <label>
            <span className="field-label">메모</span>
            <textarea value={form.memo} onChange={(event) => handleChange("memo", event.target.value)} placeholder="준비물, 참석자, 공유할 안내사항" />
          </label>
          <button className="primary-button" type="button" onClick={handleAddSchedule} disabled={saving}>
            {saving ? "저장 중..." : "추모일정 등록"}
          </button>
        </article>

        <article className="schedule-list-card">
          <div className="module-title-row">
            <h4>추모일정 목록</h4>
            <span>{schedules.length}건</span>
          </div>
          {message && <p className="status-text">{message}</p>}
          <div className="responsive-table-shell">
            <table className="room-table schedule-table">
              <caption className="visually-hidden">추모일정 목록</caption>
              <thead>
                <tr>
                  <th>일시</th>
                  <th>구분</th>
                  <th>일정명</th>
                  <th>장소</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((schedule) => (
                  <tr key={schedule.id || `${schedule.title}-${schedule.schedule_at}`}>
                    <td>{formatDateTimeText(schedule.schedule_at || schedule.date || schedule.start_time)}</td>
                    <td>{schedule.schedule_type || schedule.type || "추모일정"}</td>
                    <td>
                      <strong>{schedule.title || schedule.name}</strong>
                      {schedule.memo && <small>{schedule.memo}</small>}
                    </td>
                    <td>{schedule.location || "-"}</td>
                    <td><span className={`render-type-badge status-${schedule.status || "planned"}`}>{schedule.status || "planned"}</span></td>
                  </tr>
                ))}
                {schedules.length === 0 && (
                  <tr>
                    <td colSpan="5">등록된 추모일정이 없습니다.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </section>
  );
}

function MemorialListHubWorkspace({
  room,
  currentUserId,
  currentUserRole,
  visitorMessage,
  changeLogs,
  smsNotifications,
  restorationAssets,
  aiVideoAsset,
  templateOptions,
  onMoveTab,
}) {
  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsMessage, setRoomsMessage] = useState("");

  const authParams = {
    current_user_id: currentUserId || 3,
    current_user_role: currentUserRole || "admin",
  };

  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsMessage("");
    try {
      const res = await API.get("/memorial-rooms/", { params: authParams });
      setRooms(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.warn("추모공간 목록 조회 실패:", error);
      setRooms([]);
      setRoomsMessage("추모공간 목록 API 권한 또는 경로를 확인해 주세요.");
    } finally {
      setRoomsLoading(false);
    }
  }, [currentUserId, currentUserRole]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const sections = [
    {
      id: "memorials",
      title: "추모공간 목록",
      desc: "전체 추모공간을 조회하고 상세 화면으로 이동합니다.",
      count: rooms.length,
      actionLabel: roomsLoading ? "조회 중..." : "목록 새로고침",
      onAction: loadRooms,
      rows: rooms.slice(0, 8).map((item) => [
        item.id,
        item.title || "제목 없음",
        item.description || "설명 없음",
        item.template || "classic",
      ]),
      headers: ["ID", "추모공간명", "설명", "템플릿"],
      empty: roomsMessage || "조회된 추모공간이 없습니다.",
    },
    {
      id: "messages",
      title: "추모 메시지 목록",
      desc: "현재 추모공간의 방문객 메시지와 저장 상태를 확인합니다.",
      count: visitorMessage ? 1 : 0,
      actionLabel: "메시지 관리",
      onAction: () => onMoveTab?.("message"),
      headers: ["구분", "내용", "상태"],
      rows: visitorMessage ? [["대표 메시지", visitorMessage, "등록됨"]] : [],
      empty: "등록된 대표 추모 메시지가 없습니다.",
    },
    {
      id: "photos",
      title: "사진/미디어 목록",
      desc: "대표 사진과 AI 생성 미디어 진입 상태를 확인합니다.",
      count: room?.image_url ? 1 : 0,
      actionLabel: "사진 관리",
      onAction: () => onMoveTab?.("photo"),
      headers: ["구분", "URL", "상태"],
      rows: room?.image_url ? [["대표사진", room.image_url, "등록됨"]] : [],
      empty: "대표사진이 아직 등록되지 않았습니다.",
    },
    {
      id: "templates",
      title: "템플릿 목록",
      desc: "적용 가능한 추모관 템플릿을 조회합니다.",
      count: templateOptions?.length || 0,
      actionLabel: "템플릿 선택",
      onAction: () => onMoveTab?.("template"),
      headers: ["템플릿", "스타일", "상태"],
      rows: (templateOptions || []).map((template) => [template.label, template.id, room?.template === template.id ? "적용 중" : "선택 가능"]),
      empty: "템플릿 정보가 없습니다.",
    },
    {
      id: "ai-video",
      title: "AI 영상 목록",
      desc: "generated_video_url 기반 MP4 산출물을 조회합니다.",
      count: aiVideoAsset?.generated_video_url ? 1 : 0,
      actionLabel: "AI 영상 보기",
      onAction: () => onMoveTab?.("video"),
      headers: ["Asset ID", "상태", "영상 URL", "음성"],
      rows: aiVideoAsset ? [[aiVideoAsset.id, aiVideoAsset.generation_status, aiVideoAsset.generated_video_url || "-", aiVideoAsset.generated_voice_url ? "있음" : "없음"]] : [],
      empty: "생성된 AI 영상이 없습니다.",
    },
    {
      id: "ai-render",
      title: "AI 렌더/아바타 산출물 목록",
      desc: "복원, 렌더링, 아바타 생성 이력을 조회합니다.",
      count: restorationAssets?.length || 0,
      actionLabel: "AI 렌더 관리",
      onAction: () => onMoveTab?.("render"),
      headers: ["ID", "유형", "상태", "생성일"],
      rows: (restorationAssets || []).map((asset) => [asset.id, asset.render_type, asset.status, formatDateTimeText(asset.created_at)]),
      empty: "AI 렌더 산출물이 없습니다.",
    },
    {
      id: "change-logs",
      title: "수정이력 목록",
      desc: "인증 기반 정보 변경 이력을 조회합니다.",
      count: changeLogs?.length || 0,
      actionLabel: "수정 인증",
      onAction: () => onMoveTab?.("manage"),
      headers: ["시간", "컬럼", "변경 전", "변경 후"],
      rows: (changeLogs || []).map((log) => [formatDateTimeText(log.changed_at), log.column_name, log.previous_value, log.new_value]),
      empty: "수정이력이 없습니다.",
    },
    {
      id: "sms",
      title: "SMS 예약 목록",
      desc: "사용자별 익일 SMS 발송 예약 상태를 확인합니다.",
      count: smsNotifications?.length || 0,
      actionLabel: "수정 인증",
      onAction: () => onMoveTab?.("manage"),
      headers: ["예약시간", "수신자", "변경건수", "상태"],
      rows: (smsNotifications || []).map((sms) => [formatDateTimeText(sms.scheduled_at), sms.recipient_user_id, sms.change_count, sms.status]),
      empty: "SMS 예약 내역이 없습니다.",
    },
  ];

  return (
    <section className="publishing-list-shell list-hub-workspace">
      <div className="list-hero-card">
        <div>
          <p className="eyebrow">List View</p>
          <h3>전체 리스트 조회</h3>
          <p>홈, 메시지, 사진, 템플릿, AI 콘텐츠, AI 영상, 렌더, 수정이력까지 주요 화면의 목록형 조회를 한곳에서 확인합니다.</p>
        </div>
        <span className="list-total-badge">{sections.reduce((sum, section) => sum + Number(section.count || 0), 0)}건</span>
      </div>

      <div className="list-hub-grid">
        {sections.map((section) => (
          <article className="list-section-card" key={section.id}>
            <div className="module-title-row">
              <div>
                <h4>{section.title}</h4>
                <p>{section.desc}</p>
              </div>
              <span>{section.count}건</span>
            </div>
            <div className="responsive-table-shell compact-list-table">
              <table className="room-table">
                <caption className="visually-hidden">{section.title}</caption>
                <thead>
                  <tr>{section.headers.map((header) => <th key={header}>{header}</th>)}</tr>
                </thead>
                <tbody>
                  {section.rows.map((row, index) => (
                    <tr key={`${section.id}-${index}`}>{row.map((cell, cellIndex) => <td key={`${section.id}-${index}-${cellIndex}`}>{String(cell || "-")}</td>)}</tr>
                  ))}
                  {section.rows.length === 0 && (
                    <tr>
                      <td colSpan={section.headers.length}>{section.empty}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <button className="secondary-button small-button" type="button" onClick={section.onAction}>
              {section.actionLabel}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function LocationContentWorkspace({
  placeKeyword,
  setPlaceKeyword,
  placeCategory,
  setPlaceCategory,
  placeResults,
  placeName,
  setPlaceName,
  address,
  setAddress,
  transportMode,
  setTransportMode,
  locationResult,
  handlePlaceSearch,
  handleLocationGuide,
}) {
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [selectedRegion, setSelectedRegion] = useState("");

  const regions = ["서울", "경기도", "강원도", "전라도", "경상도", "충청도", "제주도"];

  const categories = [
    ["all", "전체"],
    ["국립/보훈", "국가/보훈"],
    ["지자체", "지자체"],
    ["민간", "민간"],
  ];

  const selectPlace = (place) => {
    setSelectedPlace(place);
    setPlaceName(place.name);
    setAddress(place.address);
  };

  const handleRegionChange = (event) => {
    const region = event.target.value;
    setSelectedRegion(region);

    if (region) {
      setPlaceKeyword(region);
      return;
    }

    setPlaceKeyword("호국원");
  };

  const getPlaceForMap = () => {
    const targetName = selectedPlace?.name || placeName;
    const targetAddress = selectedPlace?.address || address;

    const fallbackCoords = {
      국립임실호국원: { lat: 35.5121, lng: 127.1595 },
      국립영천호국원: { lat: 35.9872, lng: 128.9585 },
      국립괴산호국원: { lat: 36.7918, lng: 127.8087 },
      국립이천호국원: { lat: 37.1389, lng: 127.5224 },
      국립산청호국원: { lat: 35.2942, lng: 127.9645 },
      국립서울현충원: { lat: 37.5006, lng: 126.9727 },
    };

    const coord = fallbackCoords[targetName] || {};

    return {
      명칭: targetName,
      주소: targetAddress,
      전화번호: selectedPlace?.phone || "-",
      위도:
        selectedPlace?.lat ||
        selectedPlace?.latitude ||
        selectedPlace?.위도 ||
        coord.lat,
      경도:
        selectedPlace?.lng ||
        selectedPlace?.longitude ||
        selectedPlace?.경도 ||
        coord.lng,
    };
  };

  const getKakaoMapUrl = () => {
    const mapPlace = getPlaceForMap();
    const targetName = mapPlace["명칭"] || "방문 장소";
    const targetAddress = mapPlace["주소"] || "";
    const lat = Number(mapPlace["위도"]);
    const lng = Number(mapPlace["경도"]);

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return `https://map.kakao.com/link/map/${encodeURIComponent(targetName)},${lat},${lng}`;
    }

    return `https://map.kakao.com/?q=${encodeURIComponent(targetAddress || targetName)}`;
  };

  const openKakaoMap = () => {
    openInNewTab(getKakaoMapUrl());
  };

  const copyVisitInfo = async () => {
    const mapPlace = getPlaceForMap();
    const targetName = mapPlace["명칭"] || "방문 장소";
    const targetAddress = mapPlace["주소"] || "";
    const targetPhone = mapPlace["전화번호"] || "-";
    const mapUrl = getKakaoMapUrl();

    const text = `[방문 안내]
장소: ${targetName}
주소: ${targetAddress}
전화번호: ${targetPhone}
지도: ${mapUrl}`;

    try {
      await navigator.clipboard.writeText(text);
      alert("방문 안내 정보가 복사되었습니다. 카카오톡에 붙여넣어 공유할 수 있습니다.");
    } catch {
      window.prompt("아래 내용을 복사해서 카카오톡에 공유하세요.", text);
    }
  };

  const shareVisitInfo = async () => {
    const mapPlace = getPlaceForMap();
    const targetName = mapPlace["명칭"] || "방문 장소";
    const targetAddress = mapPlace["주소"] || "";
    const mapUrl = getKakaoMapUrl();

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${targetName} 방문 안내`,
          text: `${targetName}\n${targetAddress}`,
          url: mapUrl,
        });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }

    await copyVisitInfo();
  };

  const guideLines = locationResult
    ? [
        `장소: ${locationResult.place_name}`,
        `주소: ${locationResult.address}`,
        ...(locationResult.guidance_steps || []),
      ]
    : ["검색 결과에서 장소를 선택하고 방문 안내 생성을 누르면 안내문이 표시됩니다."];

  return (
    <section className="location-layout-final" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* ① 추모 장소 검색 */}
      <div style={{ width: "100%" }}>
        <InlineCemeterySearch
          onSelect={(place) => selectPlace(place)}
        />
      </div>

      {/* ② 선택된 장소 지도 — 전체 너비 */}
      <div style={{ width: "100%" }}>
        <KakaoMapView
          placeName={selectedPlace?.name || placeName || ""}
          address={selectedPlace?.address || address || ""}
          height="440px"
        />
        {/* 선택 후 추가 액션 */}
        {selectedPlace && (
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            {selectedPlace.phone && (
              <a href={"tel:" + selectedPlace.phone}
                style={{ fontSize: 13, color: "var(--eruso-ink-600)", textDecoration: "none" }}>
                📞 {selectedPlace.phone}
              </a>
            )}
            <button className="secondary-button small-button" type="button" onClick={shareVisitInfo}>
              💬 카톡공유
            </button>
            <button className="secondary-button small-button" type="button" onClick={copyVisitInfo}>
              📋 안내복사
            </button>
          </div>
        )}
      </div>
    </section>
  );
}


function AiVideoWorkspace({
  room,
  asset,
  loading,
  working,
  error,
  onGenerate,
  onRefresh,
  onGoToRender,
  onGoToAvatar,
  packNarration,
}) {
  const status = asset?.generation_status || "pending";
  const videoUrl = asset?.generated_video_url ? getBackendAssetUrl(asset.generated_video_url) : "";
  // packNarration: 콘텐츠팩에서 넘어온 추모시 텍스트
  const voiceUrl = asset?.generated_voice_url ? getBackendAssetUrl(asset.generated_voice_url) : "";
  const subtitleUrl = asset?.subtitle_url ? getBackendAssetUrl(asset.subtitle_url) : "";
  const isRoomMismatch = asset?.memorial_room_id && room?.id && Number(asset.memorial_room_id) !== Number(room.id);

  return (
    <section className="ai-video-workspace">
      {/* ── 기능 현황 배너 ── */}
      <div style={{
        background:"rgba(201,169,97,0.1)", border:"1.5px solid rgba(201,169,97,0.3)",
        borderRadius:2, padding:"12px 16px", marginBottom:16,
        display:"flex", gap:10, alignItems:"flex-start",
      }}>
        <span style={{ fontSize:18, flexShrink:0 }}>ℹ️</span>
        <div style={{ fontSize:13, color:"#555", lineHeight:1.7 }}>
          <strong style={{ color:"var(--navy,#2C3E50)", display:"block", marginBottom:4 }}>AI 추모 영상 — 현재 상태</strong>
          <ul style={{ margin:"0 0 0 16px", padding:0 }}>
            <li><strong>TTS 내레이션 + 자막 합성</strong>: 실제 동작 (OpenAI TTS)</li>
            <li><strong>SadTalker 립싱크 영상</strong>: 설정 완료, <strong>생성 버튼 → 서버 처리 → MP4 반환</strong></li>
            <li>⚠️ GPU 없는 환경에서는 1~5분 소요될 수 있습니다</li>
          </ul>
          <p style={{ margin:"6px 0 0", color:"#888", fontSize:12 }}>
            테스트: 아래 "AI 추모 영상 생성" 버튼 클릭 → 상태가 "생성 중"으로 바뀌고 완료 후 영상 플레이어 표시
          </p>
        </div>
      </div>

      <div className="ai-video-hero">
        <div>
          <p className="eyebrow">AI Memorial Video</p>
          <h3>{room?.title || "고인"} AI 추모 영상</h3>
          <p>
            대표 사진, 내레이션, 자동 TTS, 자막을 조합해 MP4 추모 영상을 생성하고 상세 화면에서 바로 재생합니다.
          </p>
        </div>
        <span className={`ai-video-status-pill status-${status}`}>
          {status === "completed" ? "✅ 생성 완료" : status === "processing" ? "⏳ 생성 중" : status === "failed" ? "❌ 실패" : "🕐 대기 중"}
        </span>
      </div>

      {error && <p className="ai-video-error-box">{error}</p>}
      {loading && <p className="status-text">AI 영상 정보를 불러오는 중입니다.</p>}

      {isRoomMismatch && (
        <div className="ai-video-notice">
          현재 연결된 AI 영상 asset은 추모공간 #{asset.memorial_room_id} 기준입니다. MVP 테스트 단계에서는 asset_id=1을 우선 연결하고, 다음 단계에서 room_id 기준 최신 영상 조회로 전환합니다.
        </div>
      )}

      {videoUrl ? (
        <div className="ai-video-player-card">
          <video controls preload="metadata" src={videoUrl} aria-label="AI 추모 영상">
            브라우저가 video 태그를 지원하지 않습니다.
          </video>
        </div>
      ) : (
        <div className="ai-video-empty-state">
          <strong>생성된 AI 추모 영상이 없습니다.</strong>
          <span>아래 버튼을 눌러 서버에서 MP4 미리보기 영상을 생성해 주세요.</span>
        </div>
      )}

      <div className="ai-video-info-grid">
        <article>
          <span>선택 음성</span>
          <strong>{asset?.selected_voice_profile || "자동 선택 전"}</strong>
        </article>
        <article>
          <span>사진 분위기</span>
          <strong>{asset?.face_mood || "calm"}</strong>
        </article>
        <article>
          <span>동의 상태</span>
          <strong>{asset?.consent_checked ? "실제 음성 사용 가능" : "기본 TTS만 사용"}</strong>
        </article>
      </div>

      {asset?.narration_text && (
        <div className="ai-video-script-box">
          <strong>내레이션</strong>
          <p>{asset.narration_text}</p>
        </div>
      )}

      {(voiceUrl || subtitleUrl) && (
        <div className="ai-video-output-links">
          {voiceUrl && (
            <a href={voiceUrl} target="_blank" rel="noreferrer">
              생성 음성 열기
            </a>
          )}
          {subtitleUrl && (
            <a href={subtitleUrl} target="_blank" rel="noreferrer">
              자막 파일 열기
            </a>
          )}
          {videoUrl && (
            <a href={videoUrl} target="_blank" rel="noreferrer">
              새 창에서 영상 보기
            </a>
          )}
        </div>
      )}

      <div className="ai-video-action-row" style={{ display:"flex", gap:8, marginTop:12 }}>
        <button
          style={{
            padding:"10px 20px", fontWeight:700, fontSize:14,
            background: working ? "rgba(44,62,80,0.4)" : "var(--navy,#2C3E50)",
            color:"#fff", border:"none", borderRadius:2, cursor: working ? "not-allowed" : "pointer",
          }}
          type="button" onClick={onGenerate} disabled={working}
        >
          {working ? "⏳ 영상 생성 중 (1~5분)..." : "🎬 AI 추모 영상 생성"}
        </button>
        <button
          style={{
            padding:"10px 16px", fontWeight:600, fontSize:13,
            background:"#fff", border:"1.5px solid rgba(44,62,80,0.2)",
            borderRadius:2, cursor: (loading||working) ? "not-allowed" : "pointer",
            color: "var(--navy,#2C3E50)",
          }}
          type="button" onClick={onRefresh} disabled={loading || working}
        >
          🔄 새로고침
        </button>
      </div>

          {/* ── 다음 단계 안내 (AI 영상 완료 후) ── */}
          {(status === "completed") && (onGoToRender || onGoToAvatar) && (
            <div style={{
              marginTop: 16, padding: "14px 18px",
              background: "linear-gradient(135deg, rgba(44,62,80,0.05) 0%, rgba(124,74,110,0.08) 100%)",
              borderRadius: 2, border: "1px solid rgba(44,62,80,0.12)",
              display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center",
            }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)", margin: 0, flex: "1 1 160px" }}>
                🎬 영상이 준비됐습니다. 다음 단계로 이어가세요.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {onGoToRender && (
                  <button onClick={onGoToRender} style={{
                    padding: "8px 16px", fontSize: 13, fontWeight: 700,
                    background: "var(--eruso-success)", color: "#fff",
                    border: "none", borderRadius: 2, cursor: "pointer",
                  }}>🖼️ 사진 복원하기</button>
                )}
                {onGoToAvatar && (
                  <button onClick={onGoToAvatar} style={{
                    padding: "8px 16px", fontSize: 13, fontWeight: 700,
                    background: "var(--eruso-lavender-500)", color: "#fff",
                    border: "none", borderRadius: 2, cursor: "pointer",
                  }}>🤖 추모 아바타</button>
                )}
              </div>
            </div>
          )}
    </section>
  );
}

function ContentPackWorkspace({
  roomTitle,
  memories,
  setMemories,
  mood,
  setMood,
  photos,
  setPhotos,
  photoPreviews,
  result,
  working,
  message,
  onGenerate,
  onReset,
  musicgenResult,
  musicgenWorking,
  onMusicGen,
  onGoToVideo,
  onGoToRender,
  onGoToAvatar,
}) {
  const moodOptions = [
    ["warm", "따뜻하게"],
    ["calm", "차분하게"],
    ["formal", "정중하게"],
  ];
  const playlist = result?.playlist;
  const share = result?.share;
  const progressSteps = ["문구 작성", "스타일 선택", "사진(선택)", result ? "✅ 생성 완료" : "대기"];
  // 실제 입력 기반 단계 계산
  const stepActive = result ? 4 : (memories?.trim() ? 2 : 1);
  return (
    <section style={{ display:"flex", flexDirection:"column", gap:20 }}>

      {/* ── 진행 단계 ── */}
      <div style={{
        display:"flex", alignItems:"center", gap:0,
        background:"#fff", borderRadius:2, padding:"14px 20px",
        border:"1px solid rgba(44,62,80,0.1)",
      }} aria-label="AI 콘텐츠 생성 단계">
        {progressSteps.map((step, index) => (
          <div key={step} style={{ display:"flex", alignItems:"center", flex: index < progressSteps.length-1 ? 1 : "none" }}>
            <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:5 }}>
              <div style={{
                width:28, height:28, borderRadius:"50%",
                background: index < stepActive ? "var(--navy,#2C3E50)" : "rgba(44,62,80,0.15)",
                border: `2px solid ${index < stepActive ? "var(--navy,#2C3E50)" : "rgba(44,62,80,0.2)"}`,
                display:"flex", alignItems:"center", justifyContent:"center",
                color: index < stepActive ? "#fff" : "rgba(44,62,80,0.4)",
                fontSize:12, fontWeight:700,
              }}>{index < stepActive ? "✓" : index+1}</div>
              <span style={{
                fontSize:11, fontWeight: index < stepActive ? 700 : 400,
                color: index < stepActive ? "var(--navy,#2C3E50)" : "rgba(44,62,80,0.45)",
                whiteSpace:"nowrap",
              }}>{step}</span>
            </div>
            {index < progressSteps.length-1 && (
              <div style={{
                flex:1, height:2, margin:"0 6px", marginBottom:18,
                background: index < stepActive-1 ? "var(--navy,#2C3E50)" : "rgba(44,62,80,0.12)",
              }} />
            )}
          </div>
        ))}
      </div>

      {/* ── 빌더 + 미리보기 ── */}
      <div style={{ display:"flex", gap:20, alignItems:"flex-start", flexWrap:"wrap" }}>
        <div style={{
          flex:"0 0 320px", background:"#fff", borderRadius:2,
          padding:"20px", border:"1px solid rgba(44,62,80,0.1)",
          boxShadow:"0 2px 10px rgba(0,0,0,0.05)",
        }}>
          <p style={{ fontSize:10, fontWeight:800, letterSpacing:"0.2em",
            textTransform:"uppercase", color:"var(--gold,#C9A961)", marginBottom:6 }}>Builder</p>
          <h3 style={{ fontSize:16, fontWeight:800, color:"var(--navy,#2C3E50)",
            margin:"0 0 14px", lineHeight:1.3 }}>{roomTitle} 콘텐츠 팩 생성</h3>
          <textarea
            value={memories}
            onChange={(e) => setMemories(e.target.value)}
            placeholder="사연 키워드, 사진의 상황, 가족에게 전하고 싶은 마음"
            style={{
              width:"100%", minHeight:110, padding:"10px 12px",
              border:"1.5px solid rgba(44,62,80,0.2)", borderRadius:2,
              fontSize:13, color:"#333", lineHeight:1.7,
              resize:"vertical", boxSizing:"border-box",
              fontFamily:"inherit", background:"var(--eruso-cream-50)",
            }}
          />
          <div style={{ display:"flex", gap:8, marginTop:10 }}>
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              style={{
                flex:"0 0 auto", padding:"8px 10px",
                border:"1.5px solid rgba(44,62,80,0.2)", borderRadius:2,
                fontSize:13, color:"#333", background:"#fff", cursor:"pointer",
              }}
            >
              {moodOptions.map(([value, label]) => (
                <option value={value} key={value}>{label}</option>
              ))}
            </select>
            <label style={{
              flex:1, display:"flex", alignItems:"center", justifyContent:"center",
              padding:"8px 12px", border:"1.5px dashed rgba(44,62,80,0.25)",
              borderRadius:2, cursor:"pointer", fontSize:13, color:"#555",
              background:"var(--eruso-cream-50)",
            }}>
              📎 사진 선택
              <input type="file" accept="image/*" multiple style={{ display:"none" }}
                onChange={(e) => setPhotos(Array.from(e.target.files || []))} />
            </label>
          </div>
          {photos.length > 0 && (
            <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:10 }}>
              {photos.map((photo, index) => (
                <div key={`${photo.name}-${index}`} style={{ position:"relative" }}>
                  <img src={photoPreviews[index]} alt={photo.name}
                    style={{ width:64, height:64, objectFit:"cover", borderRadius:2,
                      border:"1.5px solid rgba(44,62,80,0.15)" }} />
                </div>
              ))}
            </div>
          )}
          <button
            type="button" onClick={onGenerate} disabled={working}
            style={{
              width:"100%", marginTop:14, padding:"11px 0",
              background: working ? "rgba(44,62,80,0.4)" : "var(--navy,#2C3E50)",
              color:"#fff", border:"none", borderRadius:2,
              fontSize:14, fontWeight:700, cursor: working ? "not-allowed" : "pointer",
              letterSpacing:"0.04em",
            }}
          >
            {working ? "⏳ 생성 중..." : "콘텐츠 팩 생성"}
          </button>
          {message && (
            <p style={{
              marginTop:10, fontSize:13, lineHeight:1.6,
              color: message.startsWith("⚠️") ? "#c0392b" : "#27ae60",
              background: message.startsWith("⚠️") ? "rgba(192,57,43,0.07)" : "rgba(39,174,96,0.07)",
              borderRadius:2, padding:"8px 10px",
            }}>{message}</p>
          )}
        </div>
      </div>

      {result ? (
        <div style={{ display:"flex", flexDirection:"column", gap:20, marginTop:8 }}>

          {/* ── 결과 헤더: 새로 작성 버튼 ── */}
          <div style={{
            display:"flex", justifyContent:"space-between", alignItems:"center",
            marginBottom:4,
          }}>
            <p style={{ fontSize:12, color:"var(--text-muted,#888)", margin:0 }}>
              ✅ 콘텐츠팩 생성 완료 — 탭 이동 후 돌아와도 결과가 유지됩니다
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("새로 작성하시겠습니까? 현재 결과가 초기화됩니다.")) {
                  if (typeof onReset === "function") onReset();
                }
              }}
              style={{
                padding:"5px 14px", fontSize:12, fontWeight:600,
                background:"transparent", border:"1.5px solid var(--text-muted,#aaa)",
                borderRadius:2, cursor:"pointer", color:"var(--text-muted,#888)",
                whiteSpace:"nowrap",
              }}
            >
              + 새로 작성
            </button>
          </div>

          {/* ── 상단: 카드뉴스 미리보기 (가로 전체) ── */}
          <div style={{
            display:"flex", gap:20, alignItems:"flex-start",
            background:"rgba(44,62,80,0.04)", borderRadius:2,
            padding:"16px 20px",
          }}>
            {result.cardnews?.image_url ? (
              <img
                src={getPublicAssetUrl(result.cardnews.image_url)}
                alt="AI 추모 카드뉴스"
                style={{
                  width: 160, height: 160, objectFit:"cover",
                  borderRadius:2, flexShrink:0,
                  boxShadow:"0 4px 16px rgba(0,0,0,0.15)",
                }}
              />
            ) : (
              <div style={{
                width:160, height:160, borderRadius:2, flexShrink:0,
                background:"linear-gradient(135deg,var(--navy-deep),var(--navy-mid))",
                display:"flex", alignItems:"center", justifyContent:"center",
                fontSize:36, color:"rgba(255,255,255,0.5)",
              }}>🖼️</div>
            )}
            <div style={{ flex:1, minWidth:0 }}>
              <p style={{ fontSize:11, fontWeight:700, color:"var(--gold)",
                letterSpacing:"0.18em", textTransform:"uppercase", marginBottom:8 }}>
                AI 추모 카드뉴스
              </p>
              {/* 추모 시 라인 */}
              <div style={{ marginBottom:14 }}>
                {(result.poem_lines || []).map((line, i) => (
                  <p key={i} style={{
                    fontSize: 15, color:"var(--navy)",
                    lineHeight:1.9, margin:"2px 0",
                    fontFamily:"var(--font-serif)",
                    fontStyle: i === 0 ? "normal" : "italic",
                  }}>{line}</p>
                ))}
              </div>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                {/* ── 미리보기: 팝업창 ── */}
                {result.cardnews?.image_url && (
                  <button
                    type="button"
                    style={{
                      padding:"7px 16px", fontSize:13, fontWeight:600,
                      background:"var(--navy,#2C3E50)", color:"#fff",
                      borderRadius:"var(--radius)", border:"none", cursor:"pointer",
                    }}
                    onClick={() => {
                      const imgUrl = getPublicAssetUrl(result.cardnews.image_url);
                      // named window + 빈 URL 은 차단 시 현재 창을 덮어쓸 수 있음
                      const popup = safeWindowOpen(
                        "about:blank",
                        "_blank",
                        "width=640,height=800,resizable=yes,scrollbars=yes"
                      );
                      if (!popup) {
                        if (!openInNewTab(imgUrl)) {
                          alert("미리보기 창이 차단되었습니다. 팝업을 허용해 주세요.");
                        }
                        return;
                      }
                      try {
                        popup.document.write(
                          `<html><head><title>추모 카드 미리보기</title>
                          <style>body{margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;}
                          img{max-width:100%;max-height:100vh;object-fit:contain;}</style></head>
                          <body><img src="${imgUrl}" alt="추모 카드" /></body></html>`
                        );
                        popup.document.close();
                      } catch {
                        openInNewTab(imgUrl);
                      }
                    }}
                  >
                    🔍 미리보기
                  </button>
                )}
                {/* ── 저장: 파일 다운로드 ── */}
                {result.cardnews?.image_url && (
                  <a
                    style={{
                      padding:"7px 16px", fontSize:13, fontWeight:600,
                      border:"1.5px solid var(--navy,#2C3E50)", color:"var(--navy,#2C3E50)",
                      borderRadius:"var(--radius)", textDecoration:"none", background:"#fff",
                      cursor:"pointer", display:"inline-block",
                    }}
                    href={getPublicAssetUrl(result.cardnews.image_url)}
                    download="memorial_card.png"
                    onClick={async (e) => {
                      // cross-origin 이미지 강제 다운로드
                      e.preventDefault();
                      try {
                        const url = getPublicAssetUrl(result.cardnews.image_url);
                        const res = await fetch(url);
                        const blob = await res.blob();
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(blob);
                        a.download = "memorial_card.png";
                        a.click();
                        URL.revokeObjectURL(a.href);
                      } catch {
                        openInNewTab(getPublicAssetUrl(result.cardnews.image_url));
                      }
                    }}
                  >
                    ⬇ 저장
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* ── 하단: 플레이리스트 + QR 공유 (2열 카드) ── */}
          <div style={{ display:"flex", gap:16, alignItems:"flex-start", flexWrap:"wrap" }}>

            {/* 플레이리스트 카드 */}
            {playlist && (
              <div style={{
                flex:"1 1 260px", minWidth:0,
                background:"#fff", borderRadius:2,
                padding:"16px 20px",
                boxShadow:"0 2px 12px rgba(0,0,0,0.07)",
                border:"1px solid rgba(44,62,80,0.08)",
              }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
                  <p style={{ fontSize:11, fontWeight:700, color:"var(--text-muted)",
                    letterSpacing:"0.18em", textTransform:"uppercase", margin:0 }}>
                    🎵 추모 플레이리스트
                  </p>
                  <span style={{
                    fontSize:10, fontWeight:700, padding:"2px 8px",
                    background:"rgba(201,169,97,0.15)", color:"var(--gold,#C9A961)",
                    borderRadius:2, border:"1px solid rgba(201,169,97,0.3)",
                  }}>기획 구성 · 실제 음원 미포함</span>
                  {typeof onMusicGen === "function" && (
                    <>
                      <button
                        type="button"
                        disabled={musicgenWorking}
                        onClick={() => onMusicGen(mood)}
                        style={{
                          marginLeft:8, padding:"2px 10px", fontSize:11, fontWeight:700,
                          background: musicgenWorking ? "rgba(44,62,80,0.3)" : "var(--navy,#2C3E50)",
                          color:"#fff", border:"none", borderRadius:2, cursor: musicgenWorking ? "not-allowed" : "pointer",
                        }}
                      >
                        {musicgenWorking ? "🎵 생성 중..." : "🎵 AI 음악 생성"}
                      </button>
                      {musicgenResult && (
                        <div style={{ marginTop:12, padding:"12px 14px", background:"rgba(44,62,80,0.04)", borderRadius:2, border:"1px solid rgba(44,62,80,0.1)" }}>
                          <p style={{ fontSize:12, color:"var(--text-muted)", margin:"0 0 8px" }}>
                            🎼 생성 결과 · {musicgenResult.status === "completed" ? "✅ 완료" : musicgenResult.status === "metadata_only" ? "⏳ 모델 준비 중" : musicgenResult.status}
                          </p>
                          {(musicgenResult.playlist?.tracks || []).filter(t => t.audio_url).map((track, idx) => (
                            <div key={idx} style={{ marginBottom:6 }}>
                              <p style={{ fontSize:12, fontWeight:700, margin:"0 0 4px", color:"var(--navy)" }}>{track.title}</p>
                              <audio
                                controls
                                aria-label={track.title || "생성 음악"}
                                style={{ width:"100%", height:32 }}
                                src={track.audio_url.startsWith("http") ? track.audio_url : `${window.location.protocol}//${window.location.hostname}:9090${track.audio_url}`}
                              />
                            </div>
                          ))}
                          {!(musicgenResult.playlist?.tracks || []).some(t => t.audio_url) && (
                            <p style={{ fontSize:12, color:"var(--text-muted)", margin:0 }}>
                              {musicgenResult.status === "metadata_only"
                                ? "⏳ AI 음악 모델(~300MB)을 첫 실행 시 다운로드합니다. CPU 환경에서 1곡 생성에 2~5분 소요됩니다."
                                : "음악 파일을 생성 중입니다..."}
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
                <p style={{ fontSize:13, fontWeight:700, color:"var(--navy)", marginBottom:4 }}>
                  {playlist.genre} · {playlist.tempo}
                </p>
                <p style={{ fontSize:12, color:"var(--text-sub)", marginBottom:12, lineHeight:1.6 }}>
                  {playlist.instruments?.join(", ")}
                </p>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {playlist.tracks?.map((track) => (
                    <div key={track.title} style={{
                      display:"flex", justifyContent:"space-between", alignItems:"center",
                      padding:"8px 12px",
                      background:"rgba(44,62,80,0.04)", borderRadius:2,
                    }}>
                      <div>
                        <p style={{ fontWeight:700, fontSize:13, color:"var(--navy)", margin:0 }}>
                          {track.title}
                        </p>
                        <p style={{ fontSize:11, color:"var(--text-muted)", margin:0 }}>
                          {track.role}
                        </p>
                      </div>
                      <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                        {track.audio_url && (
                          <audio
                            controls
                            aria-label={track.title || "플레이리스트 곡"}
                            style={{ height:28, maxWidth:120 }}
                            src={track.audio_url.startsWith("http") ? track.audio_url : `${window.location.protocol}//${window.location.hostname}:9090${track.audio_url}`}
                          />
                        )}
                        <span style={{
                          fontSize:11, fontWeight:700,
                          background:"var(--navy)", color:"#fff",
                          padding:"2px 8px", borderRadius:2,
                          whiteSpace:"nowrap",
                        }}>{track.duration || `${track.duration_sec || 0}초`}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* QR 공유 카드 */}
            {share && (
              <div style={{
                flex:"1 1 220px", minWidth:0,
                background:"#fff", borderRadius:2,
                padding:"16px 20px",
                boxShadow:"0 2px 12px rgba(0,0,0,0.07)",
                border:"1px solid rgba(44,62,80,0.08)",
                display:"flex", flexDirection:"column", alignItems:"center", gap:12,
              }}>
                <p style={{ fontSize:11, fontWeight:700, color:"var(--text-muted)",
                  letterSpacing:"0.18em", textTransform:"uppercase", alignSelf:"flex-start" }}>
                  📱 QR 공유
                </p>
                {share.qr_url && (
                  <img
                    src={getPublicAssetUrl(share.qr_url)}
                    alt="공유 QR"
                    style={{ width:100, height:100, borderRadius:2 }}
                  />
                )}
                <p style={{ fontSize:11, color:"var(--text-muted)", textAlign:"center",
                  wordBreak:"break-all", margin:0 }}>
                  {share.page_url}
                </p>
                {share.kakao_share_url && (
                  <a
                    style={{
                      width:"100%", textAlign:"center",
                      padding:"9px 0", fontSize:13, fontWeight:700,
                      background:"#FEE500", color:"var(--eruso-ink-900)",
                      borderRadius:"var(--radius)", textDecoration:"none",
                    }}
                    href={share.kakao_share_url} target="_blank" rel="noreferrer"
                  >
                    카카오톡으로 공유
                  </a>
                )}
              </div>
            )}
          </div>

          {/* ── 다음 단계 안내 ── */}
          <div style={{
            marginTop: 20, padding: "16px 20px",
            background: "linear-gradient(135deg, rgba(44,62,80,0.05) 0%, rgba(74,124,89,0.08) 100%)",
            borderRadius: 2, border: "1px solid rgba(44,62,80,0.12)",
            display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center",
          }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)", margin: 0, flex: "1 1 160px" }}>
              ✨ 콘텐츠팩이 준비됐습니다. 다음 단계로 이어가세요.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {onGoToVideo && (
                <button
                  onClick={onGoToVideo}
                  style={{
                    padding: "8px 16px", fontSize: 13, fontWeight: 700,
                    background: "var(--navy)", color: "#fff",
                    border: "none", borderRadius: 2, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  🎬 AI 영상 만들기
                </button>
              )}
              {onGoToRender && (
                <button
                  onClick={onGoToRender}
                  style={{
                    padding: "8px 16px", fontSize: 13, fontWeight: 700,
                    background: "var(--eruso-success)", color: "#fff",
                    border: "none", borderRadius: 2, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  🖼️ 사진 복원하기
                </button>
              )}
              {onGoToAvatar && (
                <button
                  onClick={onGoToAvatar}
                  style={{
                    padding: "8px 16px", fontSize: 13, fontWeight: 700,
                    background: "var(--eruso-lavender-500)", color: "#fff",
                    border: "none", borderRadius: 2, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  🤖 추모 아바타
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div style={{
          display: "flex", gap: 14, marginTop: 8, flexWrap: "wrap",
        }}>
          {PACK_PLACEHOLDER_CARDS.map(({ tabId, label, desc, color }) => (
            <div key={label} style={{
              flex: "1 1 140px",
              background: "#fff",
              border: "1.5px dashed rgba(44,62,80,0.18)",
              borderRadius: 2,
              padding: "18px 16px",
              display: "flex", flexDirection: "column", gap: 8,
              opacity: 0.75,
            }}>
              <MemorialTabIcon tabId={tabId} size={26} />
              <strong style={{
                fontSize: 15, fontWeight: 800,
                color: color, letterSpacing: "0.04em",
              }}>{label}</strong>
              <span style={{
                fontSize: 12.5, color: "#555", lineHeight: 1.5,
              }}>{desc}</span>
              <span style={{
                fontSize: 11, color: "#aaa", marginTop: 2,
              }}>생성 후 표시됩니다</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function HelpDisclosure({ title, children }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="help-disclosure">
      <button
        className="help-icon-button"
        type="button"
        aria-label={title}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        ?
      </button>
      {open && (
        <div className="help-popover" role="dialog" aria-label={title}>
          <div className="help-popover-title">
            <strong>{title}</strong>
            <button type="button" onClick={() => setOpen(false)}>닫기</button>
          </div>
          <div className="help-popover-body">{children}</div>
        </div>
      )}
    </div>
  );
}

function TargetAvatarArchitecture() {
  const inputItems = [
    ["음성 기록", "음성 파일, 생전 녹음, 가족 인터뷰"],
    ["사진·영상", "얼굴 사진, 가족 영상, 대표 장면"],
    ["글·기억", "편지, 일기, 문자, 가족이 입력한 성격과 말투"],
  ];
  const processingItems = [
    ["음성 복원", "TTS/STT, 음색 분석, 말투 프로필"],
    ["얼굴 복원", "안면 복원, 표정 생성, 립싱크 준비"],
    ["언어·성격", "LLM + 기억 DB, 대사 생성, 부적절 응답 차단"],
  ];
  const outputItems = [
    ["실시간 상호작용 아바타", "가족 질문 응답, 라이브 채팅, 영상통화 고도화"],
    ["디지털 유산 아카이브", "개인화 영상 메시지, 생애 기록, 전기 콘텐츠"],
  ];

  return (
    <section className="target-avatar-architecture">
      <div className="target-arch-heading">
        <p className="eyebrow">Target System</p>
        <h4>멀티모달 AI 기반 추모 아바타 목표 구조</h4>
        <span>현재 MVP는 사진 슬라이드·TTS 미리보기까지 제공하고, 고도화 단계에서 음성 복제·립싱크·실시간 대화형 아바타로 확장합니다.</span>
      </div>
      <div className="target-arch-grid">
        <div className="target-arch-column">
          <strong>INPUT DATA</strong>
          {inputItems.map(([title, body]) => (
            <article key={title}>
              <b>{title}</b>
              <p>{body}</p>
            </article>
          ))}
        </div>
        <div className="target-arch-column">
          <strong>AI PROCESSING</strong>
          {processingItems.map(([title, body]) => (
            <article key={title}>
              <b>{title}</b>
              <p>{body}</p>
            </article>
          ))}
        </div>
        <div className="target-arch-fusion">
          <strong>MODEL FUSION</strong>
          <p>데이터 정제, 성격 특성 추출, 대화형 아바타 생성</p>
        </div>
        <div className="target-arch-column">
          <strong>OUTPUT</strong>
          {outputItems.map(([title, body]) => (
            <article key={title}>
              <b>{title}</b>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ResultBox({ title, lines }) {
  const safeLines = Array.isArray(lines)
    ? lines.filter((line) => line !== undefined && line !== null)
    : [];

  return (
    <div className="result-box">
      {title && <h3>{title}</h3>}
      {safeLines.length > 0 ? (
        safeLines.map((line, index) => (
          <p key={`${String(line)}-${index}`}>{line}</p>
        ))
      ) : (
        <p>표시할 세부 정보가 없습니다.</p>
      )}
    </div>
  );
}

function buildLocalRestorationResult({ roomTitle, photoCount, voiceSampleSeconds, memories, consentConfirmed }) {
  const similarity = Math.min(95, 82 + Math.max(0, photoCount) * 3);
  return {
    module_name: "멀티모달 AI 기반 고인 복원 모듈",
    subject: roomTitle,
    overall_stage: consentConfirmed ? "MVP 구현" : "동의 확인 필요",
    digital_twin: {
      stage: "MVP 구현",
      summary: `${roomTitle}님의 사진, 회고 문장, 추모공간 정보를 결합해 비대면 추모용 디지털 트윈 프로필을 구성합니다.`,
    },
    face_restoration: {
      stage: "MVP 구현",
      summary: "소량의 사진 데이터를 기반으로 색감 보정, 얼굴 선명화, 노이즈 제거, 대표 이미지 후보 생성을 수행합니다.",
      estimated_similarity: similarity,
      target_similarity: "95% 이상",
    },
    voice_synthesis: {
      stage: "고도화 구현",
      summary: `고유 음색과 말투 복원은 1분 이상 음성 샘플 확보 후 인터랙티브 대화형 합성으로 확장합니다. 현재 샘플 ${voiceSampleSeconds}초`,
    },
    persistent_storage: {
      stage: "고도화 구현",
      summary: "분산 스토리지와 해시 검증으로 원본 및 복원 데이터를 영속 보존합니다.",
    },
    healing_experience: {
      stage: "고도화 구현",
      summary: "유가족의 정서적 치유를 위한 비대면 추모 경험을 제공합니다.",
      safety_notes: ["유가족 동의 필수", "고인을 사칭하는 표현 제한", "생성 콘텐츠 가족 검수 후 공개"],
    },
    mvp_deliverables: [
      "디지털 트윈 프로필 카드",
      `안면 복원 준비도 및 예상 유사도 ${similarity}% 리포트`,
      `회고 기억: ${memories || "가족 회고 기록 미입력"}`,
      "고도화 로드맵 표시",
    ],
  };
}

function RestorationResult({ data }) {
  const isAvatarVideo = data.video_package?.generation_mode === "avatar_video";
  const restorationModules = [
    ["영상형 추모 아바타", data.avatar_mvp],
    ["디지털 트윈 재현", data.digital_twin],
    ["딥러닝 기반 안면 복원", data.face_restoration],
    ["음성 합성 기술", data.voice_synthesis],
    ["영속적 관리", data.persistent_storage],
    ["정서적 치유", data.healing_experience],
  ].filter(([, item]) => item);

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{data.module_name}</strong>
        <span>{data.subject} · {data.overall_stage}</span>
      </div>
      {!isAvatarVideo && <div className="restoration-module-grid">
        {restorationModules.map(([title, item]) => (
          <article key={title}>
            <div className="module-title-row">
              <h4>{title}</h4>
              <span>{item.stage || item.status || "준비 중"}</span>
            </div>
            <p>{item.summary || item.description || "세부 정보가 준비 중입니다."}</p>
            {item.estimated_similarity && <strong>예상 유사도 {item.estimated_similarity}% / 목표 {item.target_similarity}</strong>}
          </article>
        ))}
      </div>}
      {!isAvatarVideo && data.avatar_pipeline && <AvatarPipeline steps={data.avatar_pipeline} />}
      {!isAvatarVideo && data.safety_labeling && (
        <ResultBox
          title={data.safety_labeling.label}
          lines={[data.safety_labeling.notice, `통제: ${data.safety_labeling.controls.join(", ")}`]}
        />
      )}
      {!isAvatarVideo && <ResultBox title="MVP 산출물" lines={data.mvp_deliverables} />}
      {!isAvatarVideo && data.healing_experience?.safety_notes && <ResultBox title="윤리 및 안전 기준" lines={data.healing_experience.safety_notes} />}
      {!isAvatarVideo && data.uploaded_assets && <UploadedAssets data={data.uploaded_assets} />}
      {!isAvatarVideo && data.face_restoration?.candidate_images?.some((candidate) => candidate.image_url) && (
        <FaceRestorationResult data={data.face_restoration} />
      )}
      {data.video_package?.generation_mode === "avatar_video" ? (
        <AvatarVideoPackage
          data={data.video_package.avatar_package}
          notice={data.video_package.avatar_notice}
          uploadedAssets={data.uploaded_assets}
          avatarMedia={data.video_package.avatar_media}
        />
      ) : (
        data.video_package && <VideoPackage data={data.video_package} />
      )}
    </div>
  );
}

function AvatarVideoPackage({ data, notice, uploadedAssets, avatarMedia }) {
  if (!data) return null;
  const preview = data.preview_card || {};
  const speechSamples = data.speech_samples || [];
  const videoScript = data.memorial_video_script || [];
  const qnaPreview = data.sample_dialogue || [];

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{data.title}</strong>
        <span>{data.stage} · {data.status}</span>
      </div>
      {notice && <p className="ai-label-text">{notice}</p>}

      <AvatarMediaPreview
        title={data.title}
        photos={uploadedAssets?.photos || []}
        audio={uploadedAssets?.audio}
        avatarMedia={avatarMedia}
        scripts={videoScript}
        speechSamples={speechSamples}
      />

      <section className="avatar-preview-card">
        <div>
          <p className="eyebrow">Digital Human Preview</p>
          <h3>{preview.avatar_name || data.title}</h3>
          <strong>{preview.role || "가족 기록 기반 AI 추모 아바타"}</strong>
        </div>
        <p>{preview.memory_summary || data.identity_sources.life_records}</p>
        <dl>
          <div>
            <dt>입력 데이터</dt>
            <dd>사진 {data.identity_sources.photos}장 · 음성 {data.identity_sources.voice_seconds}초</dd>
          </div>
          <div>
            <dt>말투 방향</dt>
            <dd>{preview.voice_direction || data.persona_profile.speech_style}</dd>
          </div>
          <div>
            <dt>공개 기준</dt>
            <dd>{preview.disclaimer || "AI 생성 추모 콘텐츠로 표시 후 가족 검수 필요"}</dd>
          </div>
        </dl>
      </section>

      <div className="avatar-stage-grid">
        <article>
          <strong>말투/성격 프로필</strong>
          <span>{data.persona_profile.speech_style}</span>
          <p>{data.persona_profile.voice_signature || data.persona_profile.family_addressing}</p>
        </article>
        <article>
          <strong>기억 기준</strong>
          <span>{data.persona_profile.memory_anchor}</span>
          <p>{data.persona_profile.situation} · {data.persona_profile.script_source === "manual_text" ? "입력 멘트 직접 적용" : "프로필 기반 멘트 생성"}</p>
        </article>
      </div>

      {speechSamples.length > 0 && (
        <ResultBox title="말투 샘플 대사" lines={speechSamples} />
      )}

      {videoScript.length > 0 && (
        <div className="restoration-module-grid">
          {videoScript.map((script) => (
            <article key={script.scene}>
              <div className="module-title-row">
                <h4>{script.scene}</h4>
                <span>영상 대사</span>
              </div>
              <p>{script.line}</p>
            </article>
          ))}
        </div>
      )}

      <div className="restoration-module-grid">
        {qnaPreview.map((dialogue) => (
          <article key={dialogue.family}>
            <div className="module-title-row">
              <h4>{dialogue.family}</h4>
              <span>Q&A 검수용</span>
            </div>
            <p>{dialogue.avatar}</p>
          </article>
        ))}
      </div>
      <ResultBox title="대화 안전장치" lines={data.dialogue_guardrails} />
    </div>
  );
}

function AvatarMediaPreview({ title, photos, audio, avatarMedia, scripts, speechSamples }) {
  const [activeScene, setActiveScene] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const safePhotos = photos?.length ? photos : [];
  const scriptLines = scripts?.length ? scripts : [{ scene: "미리보기", line: `${title} 콘텐츠를 생성하면 여기에 영상 장면이 표시됩니다.` }];
  const sceneCount = Math.max(safePhotos.length, scriptLines.length, 1);
  const currentPhoto = safePhotos[activeScene % Math.max(safePhotos.length, 1)];
  const currentScript = scriptLines[activeScene % scriptLines.length];
  const engineOptions = avatarMedia?.engine_options || avatarMedia?.motion_pipeline || {};
  const engineArtifacts = avatarMedia?.artifacts || avatarMedia?.motion_pipeline?.artifacts || [];
  const narrationText = [
    ...scriptLines.map((script) => script.line),
    ...(speechSamples || []),
  ].join(" ");

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = window.setInterval(() => {
      setActiveScene((scene) => (scene + 1) % sceneCount);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [isPlaying, sceneCount]);

  const speakNarration = () => {
    if (!("speechSynthesis" in window)) {
      alert("현재 브라우저에서 음성 재생을 지원하지 않습니다.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(narrationText || `${title} 추모 아바타 내레이션입니다.`);
    utterance.lang = "ko-KR";
    utterance.rate = 0.86;
    utterance.pitch = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  const stopNarration = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
  };

  return (
    <section className="avatar-media-player">
      <div className="module-title-row">
        <h4>영상·음성 미리보기</h4>
        <span>{avatarMedia?.status || "preview"} · {safePhotos.length}장 · 음성 {audio ? "1개" : "TTS"}</span>
      </div>
      {avatarMedia?.video_url && (
        <div className="avatar-generated-video">
          <video controls src={getPublicAssetUrl(avatarMedia.video_url)} aria-label="아바타 미리보기 영상" />
          <div className="media-control-row">
            {avatarMedia.manifest_url && (
              <a className="secondary-button" href={getPublicAssetUrl(avatarMedia.manifest_url)} target="_blank" rel="noreferrer">
                산출물 JSON 열기
              </a>
            )}
          </div>
          <p className="status-text">{avatarMedia.note || "서버에서 생성된 MP4 영상 결과물입니다."}</p>
          {Object.keys(engineOptions).length > 0 && (
            <div className="result-box">
              <h3>움직임 생성 엔진</h3>
              <p>provider: {avatarMedia.provider || engineOptions.provider || "avatar_engine"}</p>
              {engineOptions.quality_tier && <p>quality: {engineOptions.quality_tier}</p>}
              {engineOptions.avatar_engine && <p>avatar engine: {engineOptions.avatar_engine}</p>}
              {engineOptions.source && <p>source: {engineOptions.source}</p>}
              {engineOptions.spatial_consistency && <p>spatial consistency: {engineOptions.spatial_consistency}</p>}
              {engineOptions.renderer && <p>renderer: {engineOptions.renderer}</p>}
              {engineOptions.motion_scope && <p>motion: {engineOptions.motion_scope}</p>}
              {engineOptions.camera_path && <p>camera: {engineOptions.camera_path}</p>}
              {engineOptions.model_status && <p>model status: {engineOptions.model_status}</p>}
            </div>
          )}
          {engineArtifacts.length > 0 && (
            <div className="result-box">
              <h3>3DGS 산출물</h3>
              {engineArtifacts.map((artifact) => (
                <p key={artifact.url || artifact.filename}>
                  {artifact.url ? (
                    <a className="text-link" href={getPublicAssetUrl(artifact.url)} target="_blank" rel="noreferrer">
                      {artifact.filename || artifact.type}
                    </a>
                  ) : (
                    <span>{artifact.filename || artifact.type}</span>
                  )}
                </p>
              ))}
            </div>
          )}
          {avatarMedia.driven_script?.text && (
            <div className="result-box">
              <h3>립싱크 적용 멘트</h3>
              <p>언어: {avatarMedia.driven_script.language === "ko" ? "한국어" : "영어"}</p>
              <p>{avatarMedia.driven_script.text}</p>
            </div>
          )}
        </div>
      )}
      {(avatarMedia?.avatar_source_render?.image_url || avatarMedia?.prepared_source_url) && (
        <div className="avatar-source-preview">
          <strong>생성된 아바타 소스 이미지</strong>
          <img
            src={getPublicAssetUrl(avatarMedia.avatar_source_render?.image_url || avatarMedia.prepared_source_url)}
            alt="생성된 아바타 소스"
          />
          <p>
            참고 사진을 그대로 사용하지 않고, 얼굴 특징과 입력 컨셉을 바탕으로 새 배경/새 화면의 아바타 소스를 생성해 영상 엔진에 전달합니다.
          </p>
        </div>
      )}
      <div className="avatar-video-frame">
        {currentPhoto ? (
          <img src={getPublicAssetUrl(currentPhoto.url)} alt={currentPhoto.original_filename} />
        ) : (
          <div className="image-placeholder">사진을 업로드하면 영상 장면이 표시됩니다.</div>
        )}
        <div className="avatar-video-caption">
          <strong>{currentScript.scene}</strong>
          <p>{currentScript.line}</p>
        </div>
      </div>
      <div className="media-control-row">
        <button className="secondary-button" type="button" onClick={() => setIsPlaying((playing) => !playing)}>
          {isPlaying ? "영상 미리보기 정지" : "영상 미리보기 재생"}
        </button>
        <button className="secondary-button" type="button" onClick={speakNarration}>내레이션 듣기</button>
        <button className="secondary-button" type="button" onClick={stopNarration}>음성 정지</button>
      </div>
      {audio && (
        <div className="audio-preview">
          <strong>참조 음성 원본</strong>
          <span>{audio.original_filename}</span>
          <audio controls src={getPublicAssetUrl(audio.url)} aria-label={audio.original_filename || "참조 음성"} />
          <p>이 음성은 목소리 톤과 발화 특징 분석용입니다. 입모양은 생성된 TTS 또는 실제 발화 음성을 기준으로 맞춥니다.</p>
        </div>
      )}
      {avatarMedia?.generated_tts_audio?.url && (
        <div className="audio-preview">
          <strong>립싱크용 생성 음성</strong>
          <span>{avatarMedia.generated_tts_audio.voice} · {avatarMedia.generated_tts_audio.language}</span>
          <audio controls src={getPublicAssetUrl(avatarMedia.generated_tts_audio.url)} aria-label="립싱크용 생성 음성" />
        </div>
      )}
      {avatarMedia?.error && <p className="error-text">{avatarMedia.error}</p>}
      {avatarMedia?.engine_status?.error && (
        <div className="result-box">
          <h3>딥러닝 엔진 실행 실패</h3>
          <p>provider: {avatarMedia.engine_status.provider}</p>
          <p>status: {avatarMedia.engine_status.status}</p>
          <p>{avatarMedia.engine_status.error}</p>
        </div>
      )}
      <p className="status-text">
        현재 아바타 엔진은 디퓨전 기반 공간 일관성과 3DGS 전신 움직임 파이프라인을 우선 사용하고, 엔진이 준비되지 않은 경우 서버 MP4 미리보기로 대체합니다.
      </p>
    </section>
  );
}

function AvatarPipeline({ steps }) {
  return (
    <div className="avatar-stage-grid">
      {steps.map((step) => (
        <article key={step.step}>
          <strong>{step.step}</strong>
          <span>{step.status}</span>
          <p>{step.items.join(", ")}</p>
        </article>
      ))}
    </div>
  );
}

function UploadedAssets({ data }) {
  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>업로드 샘플 데이터</strong>
        <span>사진 {data.photos?.length || 0}장 · 음성 {data.audio ? "1개" : "없음"}</span>
      </div>
      {data.photos?.length > 0 && (
        <div className="asset-thumb-grid">
          {data.photos.map((photo) => (
            <figure key={photo.stored_filename}>
              <img src={getPublicAssetUrl(photo.url)} alt={photo.original_filename} />
              <figcaption>{photo.original_filename}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {data.audio && (
        <div className="audio-preview">
          <strong>{data.audio.original_filename}</strong>
          <audio controls src={getPublicAssetUrl(data.audio.url)} aria-label={data.audio.original_filename || "업로드 음성"} />
        </div>
      )}
    </div>
  );
}

function RestorationAssetHistory({ assets, currentUser, currentUserRole, onRefresh }) {
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [editingAsset, setEditingAsset] = useState(null);
  const [editConcept, setEditConcept] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [assetMessage, setAssetMessage] = useState("");

  if (!assets?.length) {
    return <p className="status-text">이 추모공간에 저장된 AI 렌더 자료가 없습니다.</p>;
  }

  const authParams = {
    current_user_id: currentUser?.id,
    current_user_role: currentUserRole || "user",
  };

  const loadAssetDetail = async (assetId) => {
    try {
      setAssetMessage("");
      const res = await getRestorationAsset(assetId, authParams);
      setSelectedAsset(res.data);
    } catch {
      setAssetMessage("산출물 상세 조회에 실패했습니다.");
    }
  };

  const startEdit = (asset) => {
    setEditingAsset(asset);
    setEditConcept(asset.concept_description || asset.result?.video_package?.concept_description || "");
    setEditStatus(asset.status || "created");
  };

  const saveEdit = async () => {
    if (!editingAsset) return;
    try {
      await updateRestorationAsset(editingAsset.id, {
        ...authParams,
        status: editStatus,
        concept_description: editConcept,
      });
      setEditingAsset(null);
      setSelectedAsset(null);
      setAssetMessage("AI 산출물 정보가 수정되었습니다.");
      await onRefresh?.();
    } catch {
      setAssetMessage("AI 산출물 수정에 실패했습니다.");
    }
  };

  const removeAsset = async (assetId) => {
    if (!window.confirm("선택한 AI 산출물을 삭제할까요? 삭제 후 목록에서 사라집니다.")) return;
    try {
      await deleteRestorationAsset(assetId, authParams);
      setSelectedAsset(null);
      setEditingAsset(null);
      setAssetMessage("AI 산출물이 삭제되었습니다.");
      await onRefresh?.();
    } catch {
      setAssetMessage("AI 산출물 삭제에 실패했습니다.");
    }
  };

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>이 추모공간의 AI 렌더 자료</strong>
        <span>{assets.length}건</span>
      </div>
      {assetMessage && <p className="status-text">{assetMessage}</p>}
      <div className="video-scene-grid">
        {assets.map((asset) => {
          const render = asset.result?.video_package?.full_body_render || {};
          const avatarMedia = asset.result?.video_package?.avatar_media || {};
          const imageUrl = render.image_url || avatarMedia.avatar_source_render?.image_url || avatarMedia.prepared_source_url;
          const videoUrl = avatarMedia.video_url;
          return (
            <article key={asset.id}>
              {videoUrl ? (
                <video controls src={getPublicAssetUrl(videoUrl)} aria-label="AI 렌더 영상" />
              ) : imageUrl ? (
                <img src={getPublicAssetUrl(imageUrl)} alt="AI 렌더 자료" />
              ) : (
                <div className="image-placeholder">{asset.status}</div>
              )}
              <h4>{asset.render_type}</h4>
              <span className="render-type-badge">{asset.status}</span>
              <p>{asset.concept_description || asset.result?.video_package?.concept_description || "컨셉 설명 없음"}</p>
              <p>{asset.created_at ? new Date(asset.created_at).toLocaleString() : ""}</p>
              <div className="media-control-row">
                <button className="secondary-button" type="button" onClick={() => loadAssetDetail(asset.id)}>상세</button>
                <button className="secondary-button" type="button" onClick={() => startEdit(asset)}>수정</button>
                <button className="secondary-button" type="button" onClick={() => removeAsset(asset.id)}>삭제</button>
              </div>
            </article>
          );
        })}
      </div>
      {selectedAsset && (
        <div className="result-box">
          <h3>산출물 상세</h3>
          <p>ID: {selectedAsset.id}</p>
          <p>추모공간 ID: {selectedAsset.memorial_room_id}</p>
          <p>생성자: {selectedAsset.actor_user_id || "-"}</p>
          <p>소유자: {selectedAsset.owner_user_id || "-"}</p>
          <p>유형: {selectedAsset.render_type}</p>
          <p>상태: {selectedAsset.status}</p>
          <p>컨셉: {selectedAsset.concept_description || "-"}</p>
          <button className="secondary-button" type="button" onClick={() => setSelectedAsset(null)}>닫기</button>
        </div>
      )}
      {editingAsset && (
        <div className="result-box">
          <h3>산출물 수정</h3>
          <label>
            상태
            <select value={editStatus} onChange={(event) => setEditStatus(event.target.value)}>
              <option value="created">created</option>
              <option value="completed">completed</option>
              <option value="review_required">review_required</option>
              <option value="archived">archived</option>
              <option value="provider_error">provider_error</option>
            </select>
          </label>
          <label>
            컨셉 설명
            <textarea value={editConcept} onChange={(event) => setEditConcept(event.target.value)} />
          </label>
          <div className="media-control-row">
            <button className="primary-button" type="button" onClick={saveEdit}>저장</button>
            <button className="secondary-button" type="button" onClick={() => setEditingAsset(null)}>취소</button>
          </div>
        </div>
      )}
    </div>
  );
}

function VideoPackage({ data }) {
  const fullBodyRender = data.full_body_render;
  const showReferenceScenes = !fullBodyRender;

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{data.title}</strong>
        <span>{data.stage} · {data.duration_seconds}초</span>
      </div>
      {data.concept_description && <p className="status-text">반영 컨셉: {data.concept_description}</p>}
      {data.avatar_notice && <p className="ai-label-text">{data.avatar_notice}</p>}
      {fullBodyRender && <FullBodyRender data={fullBodyRender} />}
      {showReferenceScenes && (
        <div className="video-scene-grid">
          {data.scenes.map((scene) => (
            <article key={scene.order}>
              {scene.image_url ? (
                <img src={getPublicAssetUrl(scene.image_url)} alt={scene.title} />
              ) : (
                <div className="image-placeholder">{scene.title}</div>
              )}
              <h4>{scene.title}</h4>
              <span className="render-type-badge">reference_only</span>
              <p>{scene.caption}</p>
            </article>
          ))}
        </div>
      )}
      <ResultBox title="영상 내레이션" lines={[data.narration, data.output_note]} />
    </div>
  );
}

function FullBodyRender({ data }) {
  const isCompleted = data.status === "completed" && data.image_url;
  const waitingTitle = data.status === "invalid_api_key_configured" ? "API 키 확인 필요" : "AI 이미지 생성 대기";
  return (
    <div className="full-body-render-panel">
      <div className="module-title-row">
        <h4>현실감 전신 AI 렌더링</h4>
        <span>{data.status}</span>
      </div>
      {isCompleted ? (
        <img className="full-body-render-image" src={getPublicAssetUrl(data.image_url)} alt="전신 AI 렌더링 결과" />
      ) : (
        <div className="render-waiting-box">
          <strong>{waitingTitle}</strong>
          <p>이미지 결과물이 아직 생성되지 않았습니다. 실제 API 키가 적용되면 이 영역에 전신 렌더링 이미지가 표시됩니다.</p>
        </div>
      )}
      {data.provider_job_id && <p className="status-text">렌더링 작업 ID: {data.provider_job_id}</p>}
      {data.error && <p className="error-text">{data.error}</p>}
    </div>
  );
}

function FaceRestorationResult({ data }) {
  if (!data) return null;

  const candidateImages = Array.isArray(data.candidate_images)
    ? data.candidate_images
    : [];

  const pipeline = Array.isArray(data.pipeline)
    ? data.pipeline
    : [];

  const moduleName = data.module || data.module_name || "안면 복원 MVP";
  const stage = data.stage || "MVP";
  const status = data.status || "completed";
  const estimatedSimilarity = data.estimated_similarity ?? data.similarity ?? "-";
  const targetSimilarity = data.target_similarity || "95% 이상";
  const summary = data.summary || "안면 복원 후보 생성 결과가 준비되었습니다.";
  const familyReviewNote =
    data.family_review_note || "가족 검수 후 공개 여부를 결정해 주세요.";

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{moduleName}</strong>
        <span>{stage} · {status}</span>
      </div>

      <ResultBox
        title={`예상 유사도 ${estimatedSimilarity}% / 목표 ${targetSimilarity}`}
        lines={[
          summary,
          `반영 컨셉: ${data.concept_description || "미입력"}`,
          familyReviewNote,
        ]}
      />

      {candidateImages.length > 0 ? (
        <div className="restoration-module-grid">
          {candidateImages.map((candidate, index) => (
            <article key={candidate.label || `candidate-${index}`}>
              {candidate.image_url && (
                <img
                  className="candidate-preview-image"
                  src={getBackendAssetUrl(candidate.image_url)}
                  alt={candidate.label || "안면 복원 후보"}
                />
              )}
              <div className="module-title-row">
                <h4>{candidate.label || `후보 ${index + 1}`}</h4>
                <span>{candidate.similarity ?? "-"}%</span>
              </div>
              <p>{candidate.description || "후보 이미지 설명이 준비 중입니다."}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="status-text">
          아직 표시할 얼굴/표정 후보 이미지가 없습니다.
        </p>
      )}

      <ResultBox
        title="MVP 처리 파이프라인"
        lines={
          pipeline.length > 0
            ? pipeline.map(
                (step) =>
                  `${step.step || "단계"}: ${
                    step.result || step.status || "완료"
                  }`
              )
            : ["입력 사진 확인", "얼굴 특징 분석", "가족 검수용 후보 생성 준비"]
        }
      />
    </div>
  );
}

function VoiceSynthesisResult({ data }) {
  if (!data) return null;

  const dialoguePreview = Array.isArray(data.dialogue_preview)
    ? data.dialogue_preview
    : [];

  const safetyControls = Array.isArray(data.safety_controls)
    ? data.safety_controls
    : [];

  const moduleName = data.module || data.module_name || "음성·말투 프로필";
  const stage = data.stage || "MVP";
  const status = data.status || "completed";
  const sampleSeconds = data.sample_seconds ?? data.voice_sample_seconds ?? 0;
  const sampleRequirement = data.sample_requirement || "60초 이상 권장";
  const summary =
    data.summary || "업로드 음성 기반 말투 프로필 생성 결과가 준비되었습니다.";
  const previewScript =
    data.preview_script || data.script || "미리듣기 스크립트가 준비 중입니다.";

  return (
    <div className="restoration-result">
      <div className="restoration-summary">
        <strong>{moduleName}</strong>
        <span>{stage} · {status}</span>
      </div>

      <ResultBox
        title={`${sampleSeconds}초 확보 / 기준 ${sampleRequirement}`}
        lines={[
          summary,
          `반영 컨셉: ${data.concept_description || "미입력"}`,
          `미리듣기 스크립트: ${previewScript}`,
        ]}
      />

      {dialoguePreview.length > 0 ? (
        <div className="restoration-module-grid">
          {dialoguePreview.map((dialogue, index) => (
            <article key={dialogue.visitor || `dialogue-${index}`}>
              <div className="module-title-row">
                <h4>{dialogue.visitor || `대화 예시 ${index + 1}`}</h4>
                <span>응답</span>
              </div>
              <p>{dialogue.response || "응답 예시가 준비 중입니다."}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="status-text">
          아직 표시할 음성·말투 대화 예시가 없습니다.
        </p>
      )}

      <ResultBox
        title="안전 제어"
        lines={
          safetyControls.length > 0
            ? safetyControls
            : ["유가족 동의 확인", "AI 생성 표시", "가족 검수 후 공개"]
        }
      />
    </div>
  );
}


// ══ 방명록 패널 컴포넌트 ══════════════════════════════════════════
function normalizeGuestbookEntries(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.messages)) return data.messages;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function GuestbookPanel({ roomId }) {
  const [entries, setEntries]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [showAll, setShowAll]   = useState(false);
  const [rollIndex, setRollIndex] = useState(0);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    API.get(`/memorial-rooms/${roomId}/guestbook`)
      .then(res => {
        setEntries(normalizeGuestbookEntries(res.data));
        setRollIndex(0);
        setError(null);
      })
      .catch(e => {
        setError(e.response?.data?.detail || "방명록을 불러오지 못했습니다.");
      })
      .finally(() => setLoading(false));
  }, [roomId]);

  const REL_LABELS = {
    family: "가족", friend: "친구", colleague: "동료",
    acquaintance: "지인", neighbor: "이웃", other: "기타",
    가족: "가족", 친구: "친구", 동료: "동료", 이웃: "이웃", 지인: "지인", 기타: "기타",
  };

  return (
    <DetailTabShell
      eyebrow="GUESTBOOK"
      title="방명록"
      help="공개 추모관을 방문한 분들이 남긴 추모의 글입니다. 남긴글은 자동 롤링되며, 좌우로 밀어 넘길 수 있습니다."
      loading={loading}
    >
      {error && (
        <div style={{ padding: "12px 0", borderTop: "1px solid rgba(239,68,68,0.2)", borderBottom: "1px solid rgba(239,68,68,0.2)", color: "var(--eruso-danger)", fontSize: 14, wordBreak: "keep-all" }}>
          {error}
        </div>
      )}
      {!loading && !error && entries.length === 0 && (
        <DetailTabSection title="남긴글">
          <p style={{ fontSize: 15, fontWeight: 600, margin: "8px 0 0", color: "#64748b", textAlign: "center" }}>아직 남긴 글이 없습니다.</p>
          <p style={{ fontSize: 13, color: "#94a3b8", margin: "6px 0 0", textAlign: "center", wordBreak: "keep-all" }}>
            공개 추모관에서 방문자가 글을 남기면 여기에 표시됩니다.
          </p>
        </DetailTabSection>
      )}
      {!loading && !error && entries.length > 0 && (
        <DetailTabSection
          title={
            <span style={{ display: "inline-flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <span>남긴글</span>
              <span aria-live="polite">
                {Math.min(rollIndex + 1, entries.length)}/{entries.length}
              </span>
            </span>
          }
          right={
            <HelpHint label="남긴글 이용 안내">
              좌우로 밀어 글을 넘길 수 있습니다. 잠시 두면 자동으로도 차례대로 보여 줍니다.
              아래 골드 바를 눌러 원하는 위치로 바로 이동할 수도 있습니다.
            </HelpHint>
          }
        >
          <GuestbookRollingMessages
            entries={entries}
            onIndexChange={(i) => setRollIndex(i)}
          />
          <div style={{ marginTop: 20 }}>
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              style={{
                border: "none",
                background: "transparent",
                color: "#1F3556",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                padding: "8px 0",
                textDecoration: "underline",
                textUnderlineOffset: 3,
              }}
              aria-expanded={showAll}
            >
              {showAll ? "전체 목록 닫기" : "전체 목록 보기"}
            </button>
            {showAll && (
              <div style={{ display: "flex", flexDirection: "column", gap: 0, marginTop: 8 }}>
                {entries.map((entry) => (
                  <article key={entry.id} className="guestbook-entry" style={{
                    background: "transparent", borderRadius: 0, padding: "12px 0",
                    boxShadow: "none",
                    border: "none",
                    borderBottom: "1px solid rgba(28,42,68,0.1)",
                  }}>
                    <div className="guestbook-entry__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 8 }}>
                      <div className="guestbook-entry__author" style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: "50%",
                          background: "linear-gradient(135deg,#1c2a44,#2d4168)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          color: "var(--eruso-gold-600)", fontSize: 15, fontWeight: 800,
                          flexShrink: 0,
                        }}>
                          {(entry.guest_name || entry.author_name || "?")[0]}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <span className="guestbook-entry__name" style={{ fontSize: 14, fontWeight: 800, color: "var(--eruso-navy-900)" }}>
                            {entry.guest_name || entry.author_name || "익명"}
                          </span>
                          {(entry.relationship || entry.relation) && (
                            <span style={{ marginLeft: 8, fontSize: 12, color: "#64748b" }}>
                              {REL_LABELS[entry.relationship || entry.relation] || entry.relationship || entry.relation}
                            </span>
                          )}
                        </div>
                      </div>
                      {entry.created_at && (
                        <span style={{ fontSize: 11, color: "#94a3b8", flexShrink: 0, whiteSpace: "nowrap" }}>
                          {new Date(entry.created_at).toLocaleDateString("ko-KR", {
                            year: "numeric", month: "long", day: "numeric",
                          })}
                        </span>
                      )}
                    </div>
                    <p className="guestbook-entry__message" style={{
                      margin: 0, fontSize: 14, lineHeight: 1.65, color: "#334155",
                      whiteSpace: "pre-wrap", wordBreak: "keep-all",
                    }}>
                      {entry.message || entry.content || ""}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </DetailTabSection>
      )}
    </DetailTabShell>
  );
}

export default MemorialDetail;
