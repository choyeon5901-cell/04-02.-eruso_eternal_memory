/**
 * src/screens/MemorialDetailScreen.js
 * 추모관 상세 — 웹 MemorialDetail ?tab=home 정렬
 *
 * 구조:
 *   ScrollView (cream50)
 *     ├─ CompactNav (back / share)
 *     ├─ SegmentTabs (홈 / 추모록 / 사진첩 / AI 영상 / 삶 / 기억 안내)
 *     └─ TabContent (home = MemorialHomePanel)
 *   FloatingCTA (홈·기억안내 제외)
 *
 * 비즈니스 로직 보존:
 *   buildLayout / SpringCell / photoUri / PATTERNS
 *   loadPhotos / onRefresh / handleDeletePhoto / handleAddPhoto / handleShare
 *   Modal 사진 뷰어
 */
import React, {
  useState, useEffect, useCallback, useMemo, useRef,
} from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
  Modal, ScrollView, StatusBar, Platform, Animated,
  RefreshControl, Alert, Share, useWindowDimensions, TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { VideoView, useVideoPlayer } from "expo-video";
import NetInfo from "@react-native-community/netinfo";
import { BASE_URL }           from "../api/client";
import {
  getMemorialPhotos, uploadPhotoWithPointConfirm, deletePhoto, updatePhotoCaption,
  getGuestbook, getAiVideos,
  uploadPortrait, uploadBackground, uploadBgVideo, deleteBgVideo, getBgVideoStatus,
  getRoomStats, updateMemorial,
}                             from "../api/memorial";
import PhotoRestoreSheet from "../components/PhotoRestoreSheet";
import MemorialHomePanel from "../components/MemorialHomePanel";
import HomeLayoutPicker from "../components/HomeLayoutPicker";
import {
  resolveHomeLayout,
  ALLOWED_HOME_LAYOUT_IDS,
  DEFAULT_HOME_LAYOUT,
} from "../data/homeLayouts";
import { isMonumentEdition } from "../config/productEdition";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTranslation } from "react-i18next";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Shadows, Typography } from "../theme/tokens";
import { ICONS } from "../constants/iconMap";

/* ─────────────────────────────────────────────────────────────────
   상수
───────────────────────────────────────────────────────────────── */
const COLS = 3;
const GAP  = 4;

const PATTERNS = [
  { w:2,h:2 },{ w:1,h:1 },{ w:1,h:1 },
  { w:1,h:1 },{ w:1,h:2 },{ w:2,h:1 },
  { w:1,h:1 },{ w:2,h:1 },{ w:1,h:1 },
  { w:1,h:1 },{ w:1,h:1 },{ w:2,h:2 },
  { w:2,h:1 },{ w:1,h:1 },{ w:1,h:2 },
];

const TAB_DEFS = [
  { id: "home",  labelKey: "memorialDetail.tabs.home"  },
  { id: "book",  labelKey: "memorialDetail.tabs.book"  },
  { id: "photo", labelKey: "memorialDetail.tabs.photo" },
  { id: "video", labelKey: "memorialDetail.tabs.video" },
  { id: "life",  labelKey: "memorialDetail.tabs.life"  },
  { id: "guide", labelKey: "memorialDetail.tabs.guide" },
];

const HERO_H_COLLAPSED = 260;
const HERO_H_EXPANDED  = 400;

const AVATAR_COLORS = [C.lavender500, C.sage500, C.rose500];

/* ─────────────────────────────────────────────────────────────────
   Hermes 컴파일타임 상수 (StyleSheet 내 함수 호출 금지)
───────────────────────────────────────────────────────────────── */
// 프로필 사진 74×92
const PORTRAIT_W = 74;
const PORTRAIT_H = 92;
const PORTRAIT_R = 10;
// NAV 버튼 36×36
const NAV_BTN_SIZE = 36;
// 아바타 30×30
const AVATAR_SIZE = 30;

/* ─────────────────────────────────────────────────────────────────
   유틸
───────────────────────────────────────────────────────────────── */
const getSpan = (i) => PATTERNS[i % PATTERNS.length];

const formatDate = (iso) => {
  if (!iso) return "";
  const d   = new Date(iso);
  const y   = d.getFullYear();
  const m   = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}.${m}.${day}`;
};

const getAvatarColor = (i) => AVATAR_COLORS[i % AVATAR_COLORS.length];

/* ─────────────────────────────────────────────────────────────────
   사진 콜라주 레이아웃 (비즈니스 로직 보존)
───────────────────────────────────────────────────────────────── */
function buildLayout(photos, SW) {
  const CELL = (SW - GAP * (COLS + 1)) / COLS;
  const grid = []; const cells = [];
  const occupy = (r, c, w, h) => {
    for (let rr = r; rr < r + h; rr++) {
      if (!grid[rr]) grid[rr] = new Array(COLS).fill(false);
      for (let cc = c; cc < c + w; cc++) if (cc >= COLS || grid[rr][cc]) return false;
    } return true;
  };
  const mark = (r, c, w, h) => {
    for (let rr = r; rr < r + h; rr++) {
      if (!grid[rr]) grid[rr] = new Array(COLS).fill(false);
      for (let cc = c; cc < c + w; cc++) grid[rr][cc] = true;
    }
  };
  photos.forEach((photo, idx) => {
    let { w, h } = getSpan(idx); let placed = false;
    for (let row = 0; !placed && row < 999; row++) {
      for (let col = 0; !placed && col < COLS; col++) {
        let cw = w, ch = h;
        while (cw > 0 && !placed) {
          if (col + cw <= COLS && occupy(row, col, cw, ch)) {
            mark(row, col, cw, ch); cells.push({ photo, row, col, w: cw, h: ch }); placed = true;
          } else { cw--; if (cw === 0 && ch > 1) { cw = w; ch--; } }
        }
      }
    }
  });
  const maxRow = cells.reduce((m, c) => Math.max(m, c.row + c.h), 0);
  return { cells, totalH: maxRow * (CELL + GAP) + GAP, CELL };
}

function photoUri(p) {
  const u = p?.restored_url || p?.photo_url || p?.url || p?.file_path;
  if (!u) return null;
  return u.startsWith("http") ? u : `${BASE_URL}${u}`;
}

/* ─────────────────────────────────────────────────────────────────
   SpringCell (비즈니스 로직 보존)
───────────────────────────────────────────────────────────────── */
function SpringCell({ photo, w, h, left, top, CELL, onPress, onLongPress }) {
  const { t } = useTranslation();
  const scale    = useRef(new Animated.Value(1)).current;
  const pressIn  = () => Animated.spring(scale, { toValue: 0.94, useNativeDriver: true, tension: 300, friction: 10 }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 40,  friction: 3  }).start();
  const uri      = photoUri(photo);
  const cellW    = w * CELL + (w - 1) * GAP;
  const cellH    = h * CELL + (h - 1) * GAP;
  return (
    <Animated.View style={[S.collageCell, { width: cellW, height: cellH, left, top, transform: [{ scale }] }]}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        delayLongPress={600}
        style={{ flex: 1 }}
      >
        {uri
          ? <Image source={{ uri }} style={S.collageImg} resizeMode="cover" />
          : <View style={S.collagePlaceholder}>
              <Ionicons name={ICONS.image} size={28} color={C.ink400} />
            </View>
        }
        {photo.restored_url ? (
          <View style={S.restoredChip}>
            <Text style={S.restoredChipText}>{t("memorialDetail.restoredChip")}</Text>
          </View>
        ) : null}
        <View style={S.badge}>
          <Text style={S.badgeText}>{photo.sort_order}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   SegmentTabs (4탭)
───────────────────────────────────────────────────────────────── */
function SegmentTabs({ active, onChange, dark }) {
  const { t } = useTranslation();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[S.segmentWrap, dark && S.segmentWrapDark]}
      style={{ flexGrow: 0 }}
    >
      {TAB_DEFS.map((tab) => {
        const isActive = active === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => onChange(tab.id)}
            style={[S.segmentBtn, isActive && S.segmentBtnActive]}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[
              S.segmentText,
              dark && S.segmentTextDark,
              isActive && S.segmentTextActive,
            ]}>
              {t(tab.labelKey)}
            </Text>
            {isActive ? <View style={S.segmentUnderline} /> : null}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/* ─────────────────────────────────────────────────────────────────
   FloatingCTA
───────────────────────────────────────────────────────────────── */
function FloatingCTA({ onPress }) {
  const { t } = useTranslation();
  return (
    <TouchableOpacity onPress={onPress} style={S.fab} activeOpacity={0.85}>
      <Ionicons name={ICONS.pencil} size={16} color={C.white} />
      <Text style={S.fabText}>{t("memorialDetail.fabMessage")}</Text>
    </TouchableOpacity>
  );
}

/* ─────────────────────────────────────────────────────────────────
   탭 콘텐츠 컴포넌트
───────────────────────────────────────────────────────────────── */

/** 추모록 탭 — 인라인 카드 리스트 (시안 line 65~84 대응) */
/* ─────────────────────────────────────────────────────────────────
   HeroVideo — expo-video로 무음·루프·자동재생
───────────────────────────────────────────────────────────────── */
function HeroVideo({ videoUrl, posterUrl }) {
  const player = useVideoPlayer(videoUrl, (p) => {
    p.loop   = true;
    p.muted  = true;
    p.play();
  });
  return (
    <>
      {/* 포스터: 영상 로드 전 표시 */}
      {posterUrl && (
        <Image source={{ uri: posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      )}
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
      />
    </>
  );
}

function BookTab({ memorial }) {
  const { t } = useTranslation();
  const [messages,  setMessages]  = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await getGuestbook(memorial.id);
        setMessages(Array.isArray(data) ? data : []);
      } catch {
        setMessages([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [memorial.id]);

  if (loading) {
    return (
      <View style={S.emptyWrap}>
        <Text style={S.emptyText}>{t("common.loading")}</Text>
      </View>
    );
  }

  if (messages.length === 0) {
    return (
      <View style={S.emptyWrap}>
        <Ionicons name={ICONS.chatBubble} size={40} color={C.ink300} />
        <Text style={S.emptyText}>{t("memorialDetail.bookEmpty")}</Text>
      </View>
    );
  }

  return (
    <View style={S.bookContent}>
      {messages.map((msg, i) => {
        // 필드 정규화: guestbook API는 guest_name/message 반환
        const authorName = msg.guest_name || msg.author_name || msg.name || t("common.anonymous");
        const body       = msg.message || msg.content || "";
        const timeStr    = msg.created_at || "";
        return (
          <View key={msg.id ?? i} style={S.bookCard}>
            <View style={S.bookCardHeader}>
              <View style={[S.avatar, { backgroundColor: getAvatarColor(i) }]}>
                <Text style={S.avatarText}>{authorName.slice(0, 1)}</Text>
              </View>
              <View style={S.bookCardMeta}>
                <Text style={S.bookCardName}>{t("memorialDetail.guestName", { name: authorName })}</Text>
                <Text style={S.bookCardTime}>{timeStr}</Text>
              </View>
            </View>
            <Text style={S.bookCardBody}>{body}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** 대표사진 탭 — 기존 콜라주 로직 그대로 */
function PhotoTab({
  memorial, photos, layout, refreshing, onRefresh,
  readOnly, uploading, onAddPhoto, onPhotoActions, onViewPhoto,
}) {
  const { t } = useTranslation();
  return (
    <View>
      {!readOnly && (
        <TouchableOpacity style={S.addBtn} onPress={onAddPhoto} disabled={uploading}>
          <Ionicons
            name={uploading ? ICONS.clock : ICONS.add}
            size={22}
            color={C.gold600}
          />
          <Text style={S.addBtnText}>
            {uploading ? t("memorialDetail.uploading") : t("memorialDetail.addPhoto")}
          </Text>
        </TouchableOpacity>
      )}
      {photos.length === 0
        ? (
          <View style={S.emptyAlbum}>
            <Ionicons name={ICONS.camera} size={48} color={C.gold400} />
            <Text style={S.emptyAlbumText}>{t("memorialDetail.noPhotos")}</Text>
          </View>
        )
        : (
          <View style={[S.collage, { height: layout.totalH }]}>
            {layout.cells.map(({ photo, row, col, w, h }, ci) => (
              <SpringCell
                key={photo.id ?? ci}
                photo={photo} w={w} h={h} CELL={layout.CELL}
                left={GAP + col * (layout.CELL + GAP)}
                top={GAP + row * (layout.CELL + GAP)}
                onPress={() => {
                  const idx = photos.findIndex((p) => p.id === photo.id);
                  onViewPhoto(idx >= 0 ? idx : ci);
                }}
                onLongPress={() => !readOnly && onPhotoActions?.(photo)}
              />
            ))}
          </View>
        )
      }
      <View style={{ height: 100 }} />
    </View>
  );
}

/** 기억 안내 탭 — 전용 대화 화면으로 진입 */
function GuideTab({ memorial, readOnly, navigation }) {
  const { t } = useTranslation();
  return (
    <View style={S.guideTab}>
      <View style={S.guideCard}>
        <Ionicons name={ICONS.sparkle} size={22} color={C.gold600} />
        <Text style={S.guideTitle}>{t("memorialDetail.guideTitle")}</Text>
        <Text style={S.guideBody}>{t("memorialDetail.guideBody")}</Text>
        <TouchableOpacity
          style={S.guideCta}
          activeOpacity={0.85}
          onPress={() => navigation.navigate("MemorialGuide", { memorial, readOnly })}
        >
          <Text style={S.guideCtaText}>{t("memorialDetail.guideCta")}</Text>
          <Ionicons name={ICONS.arrowForward} size={16} color={C.white} />
        </TouchableOpacity>
      </View>
      <View style={{ height: 100 }} />
    </View>
  );
}

/** AI 영상 탭 — 목록 + 완료 영상 재생 모달 */
function VideoTab({ memorial }) {
  const { t } = useTranslation();
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [playUrl, setPlayUrl] = useState(null);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await getAiVideos(memorial.id);
        setVideos(Array.isArray(data) ? data : []);
        setLoadError(null);
      } catch (e) {
        setVideos([]);
        setLoadError(e?.message || t("memorialDetail.videoLoadFailed"));
      } finally {
        setLoading(false);
      }
    })();
  }, [memorial.id]);

  const BASE = require("../api/client").BASE_URL;
  const resolveUrl = (u) => {
    if (!u) return null;
    return u.startsWith("http") ? u : `${BASE}${u}`;
  };

  if (loading) {
    return <View style={S.emptyWrap}><Text style={S.emptyText}>{t("common.loading")}</Text></View>;
  }

  if (loadError) {
    return (
      <View style={S.emptyWrap}>
        <Text style={S.emptyText}>{loadError}</Text>
      </View>
    );
  }

  if (videos.length === 0) {
    return (
      <View style={S.emptyWrap}>
        <Ionicons name={ICONS.play} size={40} color={C.ink300} />
        <Text style={S.emptyText}>{t("memorialDetail.videoEmpty")}</Text>
      </View>
    );
  }

  return (
    <View style={S.videoContent}>
      {videos.map((v, i) => {
        const videoUrl = resolveUrl(v.generated_video_url);
        const thumbUrl = resolveUrl(v.source_image_url);
        const status   = v.generation_status || "unknown";
        const isDone   = status === "completed" || status === "done";
        return (
          <TouchableOpacity
            key={v.id ?? i}
            style={S.videoCard}
            activeOpacity={0.88}
            disabled={!isDone || !videoUrl}
            onPress={() => {
              if (isDone && videoUrl) setPlayUrl(videoUrl);
            }}
            accessibilityRole="button"
            accessibilityLabel={isDone ? t("memorialDetail.videoPlayA11y") : t("memorialDetail.videoGeneratingA11y")}
          >
            <View style={S.videoThumb}>
              {thumbUrl
                ? <Image source={{ uri: thumbUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                : null
              }
              <LinearGradient
                colors={["rgba(31,53,86,0.45)", "rgba(31,53,86,0.45)"]}
                style={StyleSheet.absoluteFill}
              />
              <View style={S.videoPlayBtn}>
                <Ionicons name={ICONS.play} size={16} color={C.navy700} />
              </View>
              {!isDone && (
                <View style={S.videoBadge}>
                  <Text style={S.videoBadgeText}>
                    {status === "processing" ? t("memorialDetail.generating") : status}
                  </Text>
                </View>
              )}
            </View>
            <View style={S.videoInfo}>
              <Text style={S.videoTitle}>
                {v.narration_text
                  ? v.narration_text.slice(0, 30) + "..."
                  : t("memorialDetail.videoTitleFallback", { num: i + 1 })}
              </Text>
              <Text style={S.videoMeta}>
                {t("memorialDetail.videoMetaAi", {
                  action: isDone ? t("memorialDetail.tapToPlay") : t("common.comingSoon"),
                })}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}

      <Modal
        visible={!!playUrl}
        animationType="fade"
        transparent
        onRequestClose={() => setPlayUrl(null)}
      >
        <View style={S.playerOverlay}>
          <TouchableOpacity style={S.playerClose} onPress={() => setPlayUrl(null)}>
            <Ionicons name={ICONS.close || "close"} size={24} color={C.cream50} />
          </TouchableOpacity>
          {playUrl ? <AiVideoPlayer url={playUrl} /> : null}
        </View>
      </Modal>
    </View>
  );
}

function AiVideoPlayer({ url }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.muted = false;
    p.play();
  });
  return (
    <VideoView
      style={S.playerView}
      player={player}
      allowsFullscreen
      allowsPictureInPicture
      nativeControls
      contentFit="contain"
    />
  );
}

/** 삶 탭 — memorial_name(부제) + middle_description(날짜) + description(본문) + 사진 등록 */
function LifeTab({
  memorial, readOnly,
  onUploadPortrait, onUploadBackground, onUploadBgVideo, onDeleteBgVideo,
  porUploading, bgUploading, videoUploading, bgVideoStatus, bgVideoUrl,
}) {
  const { t } = useTranslation();
  const subtitle = memorial.memorial_name || null;
  const dateLine = memorial.middle_description || null;
  const body     = memorial.description || null;

  return (
    <View style={S.lifeContent}>
      <View style={S.lifeCard}>
        {/* 부제목 — memorial_name */}
        {subtitle ? (
          <Text style={S.lifeSubtitle}>{subtitle}</Text>
        ) : null}
        {/* 날짜·금언 — middle_description */}
        {dateLine ? (
          <Text style={S.lifeDateLine}>{dateLine}</Text>
        ) : null}
        {/* 본문 — description */}
        <Text style={S.lifeBody}>
          {body || t("memorialDetail.lifeNoBio")}
        </Text>
      </View>
      {!readOnly && (
        <View style={S.lifeActions}>
          <TouchableOpacity
            style={S.lifeActionBtn}
            onPress={onUploadPortrait}
            disabled={porUploading}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <Ionicons name={ICONS.person} size={22} color={C.navy900} />
            <Text style={S.lifeActionText} numberOfLines={2}>
              {porUploading ? t("memorialDetail.uploading") : t("memorialDetail.portraitUpload")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={S.lifeActionBtn}
            onPress={onUploadBackground}
            disabled={bgUploading}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <Ionicons name={ICONS.images} size={22} color={C.navy900} />
            <Text style={S.lifeActionText} numberOfLines={2}>
              {bgUploading ? t("memorialDetail.uploading") : t("memorialDetail.bgPhotoChange")}
            </Text>
          </TouchableOpacity>
          {/* ── 배경영상 버튼 ── */}
          <TouchableOpacity
            style={[S.lifeActionBtn, videoUploading && { opacity: 0.5 }]}
            onPress={onUploadBgVideo}
            disabled={videoUploading || bgVideoStatus === "processing"}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <Ionicons name={ICONS.videocam} size={22} color={C.gold600} />
            <Text style={[S.lifeActionText, S.lifeActionTextGold]} numberOfLines={2}>
              {videoUploading
                ? t("memorialDetail.uploading")
                : bgVideoStatus === "processing"
                ? t("memorialDetail.processing")
                : bgVideoUrl
                ? t("memorialDetail.bgVideoChange")
                : t("memorialDetail.bgVideoRegister")}
            </Text>
          </TouchableOpacity>
          {/* 배경영상 삭제 버튼 */}
          {(bgVideoUrl || bgVideoStatus === "ready") && (
            <TouchableOpacity
              style={S.lifeActionBtnDanger}
              onPress={onDeleteBgVideo}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Ionicons name={ICONS.videoRemove} size={22} color={C.danger} />
              <Text style={[S.lifeActionText, S.lifeActionTextDanger]} numberOfLines={2}>
                {t("memorialDetail.bgVideoRemove")}
              </Text>
            </TouchableOpacity>
          )}
          {/* 처리 중 안내 */}
          {bgVideoStatus === "processing" && (
            <Text style={S.bgVideoProcessing}>
              {t("memorialDetail.bgVideoProcessing")}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   메인 화면
───────────────────────────────────────────────────────────────── */
export default function MemorialDetailScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { memorial, readOnly = false } = route.params;
  // deceased: nested 객체 우선, 없으면 flat 필드로 합성 (API 응답 구조 양쪽 호환)
  const deceased = memorial.deceased ?? (
    (memorial.deceased_name || memorial.birth_date || memorial.death_date)
      ? {
          id:         memorial.deceased_id ?? null,
          name:       memorial.deceased_name ?? null,
          birth_date: memorial.birth_date ?? null,
          death_date: memorial.death_date ?? null,
          biography:  null,
          portrait_url: memorial.portrait_url ?? null,
        }
      : null
  );
  const { width: SW, height: SH } = useWindowDimensions();

  const [photos,       setPhotos]       = useState([]);
  const [uploading,    setUploading]    = useState(false);
  const [refreshing,   setRefreshing]   = useState(false);
  const [tab,          setTab]          = useState("home");
  const [viewerIdx,    setViewerIdx]    = useState(null);
  const [restorePhoto, setRestorePhoto] = useState(null);
  const [bgUploading,    setBgUploading]    = useState(false);
  const [porUploading,   setPorUploading]   = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [bgVideoStatus,  setBgVideoStatus]  = useState(memorial?.bg_video_status || "none");
  const [bgVideoUrl,     setBgVideoUrl]     = useState(memorial?.bg_video_url    || null);
  const [bgPosterUrl,    setBgPosterUrl]     = useState(memorial?.bg_video_poster_url || null);
  const [isCellular,     setIsCellular]     = useState(false);
  const [homeLayoutId,   setHomeLayoutId]   = useState(DEFAULT_HOME_LAYOUT);
  const [layoutPickerOpen, setLayoutPickerOpen] = useState(false);
  const [captionEdit, setCaptionEdit] = useState(null); // { photo, text }
  const monumentUI = isMonumentEdition();
  // ── HERO 확장/축소 애니메이션 ──
  const heroAnim    = useRef(new Animated.Value(HERO_H_COLLAPSED)).current;
  const detailsAnim = useRef(new Animated.Value(0)).current;
  const heroExpanded     = useRef(false);
  const autoCollapseRef  = useRef(null);
  const heroScrollY      = useRef(0);
  // 통계 (D)
  const [roomStats,    setRoomStats]    = useState({
    todayVisits: memorial.todayVisits ?? 0,
    totalVisits: memorial.totalVisits ?? 0,
    messageCount: memorial.messageCount ?? 0,
  });

  /* ── 비즈니스 로직 (보존) ─────────────────────────────────── */
  const loadPhotos = useCallback(async () => {
    try {
      const d = await getMemorialPhotos(memorial.id);
      setPhotos(Array.isArray(d) ? d : []);
    } catch {
      setPhotos([]);
    }
  }, [memorial.id]);

  useEffect(() => { loadPhotos(); }, [loadPhotos]);

  // 홈 레이아웃 — 서버값 우선, 없으면 로컬 캐시 (확장성: 카탈로그 id만 저장)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fromServer = memorial?.home_layout;
      if (fromServer && ALLOWED_HOME_LAYOUT_IDS.includes(fromServer)) {
        if (!cancelled) setHomeLayoutId(fromServer);
        return;
      }
      try {
        const key = `memorial_home_layout_${memorial.id}`;
        const saved = await AsyncStorage.getItem(key);
        if (!cancelled && saved && ALLOWED_HOME_LAYOUT_IDS.includes(saved)) {
          setHomeLayoutId(saved);
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [memorial.id, memorial?.home_layout]);

  const handleSelectHomeLayout = useCallback(async (id) => {
    const next = resolveHomeLayout(id).id;
    setHomeLayoutId(next);
    try {
      await AsyncStorage.setItem(`memorial_home_layout_${memorial.id}`, next);
    } catch {}
    try {
      await updateMemorial(memorial.id, { home_layout: next });
    } catch {
      // 서버 미배포/구버전이면 로컬만 유지 — 사용자 선택은 보장
    }
  }, [memorial.id]);

  // 통계 로딩 (D)
  useEffect(() => {
    getRoomStats(memorial.id).then((s) => {
      if (s && (s.totalVisits > 0 || s.messageCount > 0)) {
        setRoomStats(s);
      }
    }).catch(() => {});
  }, [memorial.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPhotos();
    setRefreshing(false);
  };

  const handleDeletePhoto = (photo) => {
    Alert.alert(t("memorialDetail.deletePhotoTitle"), t("memorialDetail.deletePhotoConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("album.delete"), style: "destructive",
        onPress: async () => {
          try {
            await deletePhoto(memorial.id, photo.id);
            await loadPhotos();
          } catch {
            Alert.alert(t("common.error"), t("memorialDetail.deleteFailed"));
          }
        },
      },
    ]);
  };

  const handleEditCaption = (photo) => {
    setCaptionEdit({ photo, text: photo.caption || "" });
  };
  const handleSaveCaption = async () => {
    if (!captionEdit?.photo) return;
    try {
      await updatePhotoCaption(memorial.id, captionEdit.photo.id, captionEdit.text);
      setCaptionEdit(null);
      await loadPhotos();
    } catch {
      Alert.alert(t("common.error"), t("memorialDetail.captionUpdateFailed", { defaultValue: "설명 수정에 실패했습니다." }));
    }
  };
  const handlePhotoActions = (photo) => {
    Alert.alert(
      t("memorialDetail.photoActionsTitle", { defaultValue: "대표사진 관리" }),
      photo.caption || t("memorialDetail.photoActionsHint", { defaultValue: "사진을 관리합니다." }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("memorialDetail.editCaption", { defaultValue: "설명 수정" }),
          onPress: () => handleEditCaption(photo),
        },
        {
          text: t("album.delete"),
          style: "destructive",
          onPress: () => handleDeletePhoto(photo),
        },
      ],
    );
  };

  const handleAddPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(t("memorialDetail.permissionTitle"), t("memorialDetail.permissionMessage"));
      return;
    }
    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        quality: 0.85,
        selectionLimit: 10,
      });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions?.Images ?? "Images",
        allowsMultipleSelection: true,
        quality: 0.85,
      });
    }
    if (!result || result.canceled) return;
    setUploading(true);
    let ok = 0, fail = 0;
    const askConfirm = (message) =>
      new Promise((resolve) => {
        Alert.alert(
          t("common.notice"),
          message,
          [
            { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
            { text: t("common.confirm"), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) },
        );
      });
    for (const asset of result.assets) {
      try {
        await uploadPhotoWithPointConfirm(memorial.id, asset.uri, askConfirm);
        ok++;
      } catch {
        fail++;
      }
    }
    setUploading(false);
    await loadPhotos();
    if (ok > 0) {
      Alert.alert(
        t("memorialDetail.uploadComplete"),
        t("memorialDetail.uploadPhotosSuccess", { count: ok })
          + (fail > 0 ? t("memorialDetail.uploadPhotosFailSuffix", { fail }) : ""),
      );
    } else if (fail > 0) {
      Alert.alert(t("memorialDetail.uploadFailedTitle"), t("memorialDetail.uploadFailedMessage"));
    }
  };

  // ── 배경사진 업로드 ─────────────────────────────────────────
  const handleUploadBackground = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(t("memorialDetail.permissionTitle"), t("memorialDetail.permissionMessage"));
      return;
    }
    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions?.Images ?? "Images", quality: 0.85,
      });
    }
    if (!result || result.canceled) return;
    setBgUploading(true);
    try {
      await uploadBackground(memorial.id, result.assets[0].uri);
      Alert.alert(t("memorialDetail.uploadComplete"), t("memorialDetail.bgPhotoUpdated"));
    } catch {
      Alert.alert(t("common.error"), t("memorialDetail.bgPhotoUploadFailed"));
    }
    finally { setBgUploading(false); }
  };

  // ── 셀룰러 감지 ─────────────────────────────────────────────
  useEffect(() => {
    NetInfo.fetch().then(state => {
      if (state.type === "cellular") setIsCellular(true);
    });
  }, []);

  // ── 배경영상 폴링 ─────────────────────────────────────────────
  const startBgVideoPolling = useCallback(() => {
    let attempts = 0;
    const poll = async () => {
      if (attempts++ > 30) return;
      try {
        const data = await getBgVideoStatus(memorial.id);
        if (data.status === "ready") {
          setBgVideoStatus("ready");
          setBgVideoUrl(data.bg_video_url);
          setBgPosterUrl(data.bg_video_poster_url);
          Alert.alert(t("memorialDetail.uploadComplete"), t("memorialDetail.bgVideoReady"));
        } else if (data.status === "failed") {
          setBgVideoStatus("failed");
          Alert.alert(
            t("memorialDetail.processFailedTitle"),
            t("memorialDetail.processFailedMessage"),
          );
        } else {
          setTimeout(poll, 10000);
        }
      } catch { setTimeout(poll, 10000); }
    };
    setTimeout(poll, 10000);
  }, [memorial.id]);

  // ── 배경영상 업로드 ──────────────────────────────────────────
  const handleUploadBgVideo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(t("memorialDetail.permissionTitle"), t("memorialDetail.permissionMessage"));
      return;
    }

    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        videoMaxDuration: 15,
        quality: 0.7,
      });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 0.7 });
    }
    if (!result || result.canceled) return;
    const asset = result.assets[0];

    // 클라이언트 검증
    if (asset.fileSize && asset.fileSize > 20 * 1024 * 1024) {
      Alert.alert(
        t("memorialDetail.sizeExceededTitle"),
        t("memorialDetail.sizeExceededMessage", {
          size: (asset.fileSize / 1024 / 1024).toFixed(1),
        }),
      );
      return;
    }
    const dur = asset.duration ? asset.duration / 1000 : null;
    if (dur && dur > 15.5) {
      Alert.alert(
        t("memorialDetail.durationExceededTitle"),
        t("memorialDetail.durationExceededMessage", { seconds: dur.toFixed(1) }),
      );
      return;
    }

    Alert.alert(
      t("memorialDetail.bgVideoUploadTitle"),
      t("memorialDetail.bgVideoUploadConfirm"),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("memorialDetail.upload"), onPress: async () => {
          setVideoUploading(true);
          setBgVideoStatus("processing");
          try {
            await uploadBgVideo(memorial.id, asset.uri, dur);
            Alert.alert(
              t("memorialDetail.bgVideoUploadCompleteTitle"),
              t("memorialDetail.bgVideoUploadCompleteMessage"),
            );
            startBgVideoPolling();
          } catch (e) {
            setBgVideoStatus("failed");
            Alert.alert(
              t("memorialDetail.uploadFailed"),
              e?.message || t("memorialDetail.retryLater"),
            );
          } finally { setVideoUploading(false); }
        }},
      ]
    );
  };

  // ── 배경영상 삭제 ────────────────────────────────────────────
  const handleDeleteBgVideo = () => {
    Alert.alert(t("memorialDetail.bgVideoDeleteTitle"), t("memorialDetail.bgVideoDeleteConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("album.delete"), style: "destructive", onPress: async () => {
        try {
          await deleteBgVideo(memorial.id);
          setBgVideoStatus("none");
          setBgVideoUrl(null);
          setBgPosterUrl(null);
        } catch {
          Alert.alert(t("common.error"), t("memorialDetail.deleteFailed"));
        }
      }},
    ]);
  };

  // ── 고인사진(초상) 업로드 ────────────────────────────────────
  const handleUploadPortrait = async () => {
    // 방어적 고인 확인: deceased_id(flat) 또는 deceased.id(nested) 또는 deceased_name 중 하나라도 있으면 OK
    const hasDeceased =
      !!memorial?.deceased_id ||
      !!memorial?.deceased?.id ||
      !!(memorial?.deceased_name || memorial?.deceased?.name);
    if (!hasDeceased) {
      Alert.alert(
        t("memorialDetail.deceasedNameRequiredTitle"),
        t("memorialDetail.deceasedNameRequiredMessage"),
        [{ text: t("common.confirm"), style: "default" }]
      );
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(t("memorialDetail.permissionTitle"), t("memorialDetail.permissionMessage"));
      return;
    }
    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions?.Images ?? "Images", quality: 0.9,
      });
    }
    if (!result || result.canceled) return;
    setPorUploading(true);
    try {
      await uploadPortrait(memorial.id, result.assets[0].uri);
      Alert.alert(t("memorialDetail.uploadComplete"), t("memorialDetail.portraitUploaded"));
    } catch (e) {
      let msg;
      if (e?._type === 'heic') {
        msg = t("memorialDetail.heicUnsupported");
      } else if (e?.code === 'ECONNABORTED' || e?.message?.includes('timeout')) {
        msg = t("memorialDetail.uploadTimeout");
      } else if (!e?.response) {
        msg = t("memorialDetail.serverUnreachable");
      } else {
        msg = e?.response?.data?.detail || t("memorialDetail.portraitUploadFailed");
      }
      Alert.alert(t("memorialDetail.uploadFailed"), msg);
    }
    finally { setPorUploading(false); }
  };

  const handleShare = async () => {
    const n = memorial.title || deceased?.name || memorial.memorial_name;
    try {
      await Share.share({
        memorial_name: t("memorialDetail.shareMemorialName", { name: n }),
        message: t("memorialDetail.shareMessage", {
          name: n,
          url: `${BASE_URL}/api/app/memorial/${memorial.id}/public`,
        }),
      });
    } catch {}
  };

  /* ── 파생 값 ───────────────────────────────────────────────── */
  const layout   = useMemo(() => buildLayout(photos, SW), [photos, SW]);
  // 이름: title(추모관명) 우선
  const name     = memorial.title || deceased?.name || memorial.memorial_name || t("common.memorial");
  const deceasedDisplay = t("memorialDetail.deceasedDisplay", {
    prefix: t("common.deceasedPrefix"),
    name,
  });
  // HERO 서브: middle_description (날짜·금언)
  const heroSub  = memorial.middle_description || null;
  // 배경영상 URL 해석
  const bgVideoResolved = bgVideoUrl
    ? (bgVideoUrl.startsWith("http") ? bgVideoUrl : `${BASE_URL}${bgVideoUrl}`)
    : null;
  const bgPosterResolved = bgPosterUrl
    ? (bgPosterUrl.startsWith("http") ? bgPosterUrl : `${BASE_URL}${bgPosterUrl}`)
    : null;
  // 배경영상 재생 여부: ready 상태 + 셀룰러가 아닐 때만 자동재생
  const showVideo = bgVideoStatus === "ready" && !!bgVideoResolved && !isCellular;

  const heroUri  = memorial.bg_image_url
    ? (memorial.bg_image_url.startsWith("http") ? memorial.bg_image_url : `${BASE_URL}${memorial.bg_image_url}`)
    : memorial.image_url
    ? (memorial.image_url.startsWith("http") ? memorial.image_url : `${BASE_URL}${memorial.image_url}`)
    : null;
  const portraitUri =
    (memorial.portrait_url
      ? (memorial.portrait_url.startsWith("http") ? memorial.portrait_url : `${BASE_URL}${memorial.portrait_url}`)
      : null)
    || (memorial.image_url
      ? (memorial.image_url.startsWith("http") ? memorial.image_url : `${BASE_URL}${memorial.image_url}`)
      : null)
    || (deceased?.portrait_url
      ? (deceased.portrait_url.startsWith("http") ? deceased.portrait_url : `${BASE_URL}${deceased.portrait_url}`)
      : null);
  const birthDate = formatDate(deceased?.birth_date);
  const deathDate = formatDate(deceased?.death_date);
  const dateStr   = [birthDate, deathDate].filter(Boolean).join(" · ");
  const homeDescription = memorial.description || deceased?.biography || null;

  /* ── 탭 콘텐츠 라우팅 ─────────────────────────────────────── */
  const renderTabContent = () => {
    switch (tab) {
      case "home":
        return (
          <MemorialHomePanel
            memorial={memorial}
            name={name}
            dateStr={dateStr}
            description={homeDescription}
            portraitUri={portraitUri}
            heroUri={heroUri}
            homeLayoutId={homeLayoutId}
            readOnly={readOnly}
            onChangeLayout={() => setLayoutPickerOpen(true)}
            onSelectTab={setTab}
          />
        );
      case "book":
        return <BookTab memorial={memorial} />;
      case "photo":
        return (
          <PhotoTab
            memorial={memorial}
            photos={photos}
            layout={layout}
            refreshing={refreshing}
            onRefresh={onRefresh}
            readOnly={readOnly}
            uploading={uploading}
            onAddPhoto={handleAddPhoto}
            onPhotoActions={handlePhotoActions}
            onViewPhoto={setViewerIdx}
            SW={SW}
            SH={SH}
          />
        );
      case "video":
        return (
          <View style={S.emptyWrap}>
            <Text style={[S.emptyText, { fontWeight: "700", fontSize: 16, color: C.navy900 }]}>
              {t("memorialDetail.tabs.video")}
            </Text>
            <Text style={[S.emptyText, { marginTop: 8 }]}>{t("common.comingSoon")}</Text>
            <Text style={[S.emptyText, { marginTop: 4 }]}>{t("common.comingSoonDetail")}</Text>
          </View>
        );
      case "life":
        return (
          <LifeTab
            memorial={memorial}
            readOnly={readOnly}
            onUploadPortrait={handleUploadPortrait}
            onUploadBackground={handleUploadBackground}
            onUploadBgVideo={handleUploadBgVideo}
            onDeleteBgVideo={handleDeleteBgVideo}
            porUploading={porUploading}
            bgUploading={bgUploading}
            videoUploading={videoUploading}
            bgVideoStatus={bgVideoStatus}
            bgVideoUrl={bgVideoResolved}
          />
        );
      case "guide":
        return (
          <GuideTab
            memorial={memorial}
            readOnly={readOnly}
            navigation={navigation}
          />
        );
      default:
        return null;
    }
  };

  /* ── HERO 확장/축소 ─────────────────────────────────────── */
  const collapseHero = useCallback(() => {
    if (!heroExpanded.current) return;
    heroExpanded.current = false;
    if (autoCollapseRef.current) { clearTimeout(autoCollapseRef.current); autoCollapseRef.current = null; }
    Animated.parallel([
      Animated.spring(heroAnim,    { toValue: HERO_H_COLLAPSED, useNativeDriver: false, damping: 22, mass: 0.9 }),
      Animated.timing(detailsAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [heroAnim, detailsAnim]);

  const expandHero = useCallback(() => {
    if (heroExpanded.current) return;
    heroExpanded.current = true;
    if (autoCollapseRef.current) clearTimeout(autoCollapseRef.current);
    Animated.parallel([
      Animated.spring(heroAnim,    { toValue: HERO_H_EXPANDED, useNativeDriver: false, damping: 22, mass: 0.9 }),
      Animated.timing(detailsAnim, { toValue: 1, duration: 260, useNativeDriver: true }),
    ]).start();
    autoCollapseRef.current = setTimeout(collapseHero, 5000);
  }, [heroAnim, detailsAnim, collapseHero]);

  const toggleHero = useCallback(() => {
    heroExpanded.current ? collapseHero() : expandHero();
  }, [collapseHero, expandHero]);

  /* ── NavTop 오프셋: StatusBar 높이 (SafeAreaView 미사용) ─── */
  const navTop = Platform.OS === "android"
    ? (StatusBar.currentHeight ?? 24) + 16
    : 54;

  /* ── render ────────────────────────────────────────────────── */
  return (
    <View style={[S.root, monumentUI && S.rootDark]}>
      <StatusBar
        barStyle={monumentUI ? "light-content" : "dark-content"}
        backgroundColor={monumentUI ? "#05080f" : C.cream50}
      />

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={monumentUI ? "#fff" : C.gold600}
            colors={[C.gold600]}
          />
        }
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        style={monumentUI ? { backgroundColor: "#05080f" } : undefined}
      >
        {/* ── Compact nav ─────────────────────── */}
        <View style={[
          S.compactNav,
          { paddingTop: navTop },
          monumentUI && S.compactNavDark,
        ]}>
          <TouchableOpacity
            style={S.compactNavBtn}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t("memorialDetail.backA11y")}
          >
            <Ionicons name={ICONS.arrowLeft} size={18} color={monumentUI ? "#f3eee3" : C.navy900} />
          </TouchableOpacity>
          <Text style={[S.compactNavTitle, monumentUI && S.compactNavTitleDark]} numberOfLines={1}>
            {deceasedDisplay}
          </Text>
          <TouchableOpacity
            style={S.compactNavBtn}
            onPress={handleShare}
            accessibilityRole="button"
            accessibilityLabel={t("memorialDetail.shareA11y")}
          >
            <Ionicons name={ICONS.share} size={18} color={monumentUI ? "#f3eee3" : C.navy900} />
          </TouchableOpacity>
        </View>

        {/* ── SegmentTabs ───────────────────────────────── */}
        <SegmentTabs active={tab} onChange={setTab} dark={monumentUI} />

        {/* ── TabContent ────────────────────────────────── */}
        {renderTabContent()}
      </ScrollView>

      {/* ── FloatingCTA ───────────────────────────────────── */}
      {tab !== "guide" && tab !== "home" && (
        <FloatingCTA
          onPress={() => navigation.navigate("GuestbookCompose", { memorial })}
        />
      )}

      {/* ── 사진 전체화면 뷰어 (비즈니스 로직 보존) ────────── */}
      <Modal
        visible={viewerIdx !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerIdx(null)}
        statusBarTranslucent
      >
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          {viewerIdx !== null && (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              contentOffset={{ x: viewerIdx * SW, y: 0 }}
              style={{ flex: 1 }}
            >
              {photos.map((p, i) => {
                const uri = photoUri(p);
                return (
                  <TouchableOpacity
                    key={p.id ?? i}
                    activeOpacity={1}
                    onPress={() => setViewerIdx(null)}
                    style={{
                      width: SW, height: SH,
                      justifyContent: "center",
                      alignItems: "center",
                      backgroundColor: "#000",
                    }}
                  >
                    {uri
                      ? <Image source={{ uri }} style={{ width: SW, height: SH }} resizeMode="contain" />
                      : <Ionicons name={ICONS.image} size={48} color={C.ink400} />
                    }
                    <View style={S.viewerCaption} pointerEvents="none">
                      <Text style={S.viewerOrder}>{p.sort_order ?? (i + 1)}</Text>
                      {p.caption ? <Text style={S.viewerCaptionText}>{p.caption}</Text> : null}
                      <Text style={S.viewerHint}>{t("memorialDetail.tapToClose")}</Text>
                    </View>
                    {!readOnly && (
                      <TouchableOpacity
                        style={S.viewerRestoreBtn}
                        onPress={() => {
                          setRestorePhoto({
                            ...p,
                            photo_url: p.photo_url || p.url || p.file_path,
                          });
                          setViewerIdx(null);
                        }}
                      >
                        <Text style={S.viewerRestoreText}>{t("memorialDetail.aiRestore")}</Text>
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      </Modal>

      <HomeLayoutPicker
        visible={layoutPickerOpen}
        currentId={homeLayoutId}
        onClose={() => setLayoutPickerOpen(false)}
        onSelect={handleSelectHomeLayout}
      />

      <PhotoRestoreSheet
        visible={!!restorePhoto}
        photo={restorePhoto}
        onClose={() => setRestorePhoto(null)}
        onDone={() => loadPhotos()}
      />

      <Modal
        visible={!!captionEdit}
        transparent
        animationType="fade"
        onRequestClose={() => setCaptionEdit(null)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 24 }}>
          <View style={{ backgroundColor: "#fff", borderRadius: 2, padding: 18 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#1F3556", marginBottom: 10 }}>
              {t("memorialDetail.editCaption", { defaultValue: "설명 수정" })}
            </Text>
            <TextInput
              value={captionEdit?.text || ""}
              onChangeText={(text) => setCaptionEdit((prev) => (prev ? { ...prev, text } : prev))}
              placeholder={t("memorialDetail.captionPlaceholder", { defaultValue: "사진 설명을 입력하세요" })}
              maxLength={200}
              style={{
                borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 2,
                paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 14,
              }}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                onPress={() => setCaptionEdit(null)}
                style={{ flex: 1, paddingVertical: 12, borderRadius: 2, backgroundColor: "#F3F4F6", alignItems: "center" }}
              >
                <Text style={{ fontWeight: "600", color: "#6B7280" }}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveCaption}
                style={{ flex: 1, paddingVertical: 12, borderRadius: 2, backgroundColor: "#1F3556", alignItems: "center" }}
              >
                <Text style={{ fontWeight: "700", color: "#fff" }}>{t("common.save", { defaultValue: "저장" })}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   스타일 (시안 MobileMemorial.jsx 치수 기준)
───────────────────────────────────────────────────────────────── */
const S = StyleSheet.create({
  /* 루트 */
  root: {
    flex: 1,
    backgroundColor: C.cream50,
  },
  rootDark: {
    backgroundColor: "#05080f",
  },

  /* Compact nav — 웹 memorial 헤더 대응 */
  compactNav: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 8,
    backgroundColor: C.cream50,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(31,53,86,0.10)",
  },
  compactNavDark: {
    backgroundColor: "#05080f",
    borderBottomColor: "rgba(199,166,91,0.2)",
  },
  compactNavBtn: {
    width: NAV_BTN_SIZE,
    height: NAV_BTN_SIZE,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(199,166,91,0.2)",
  },
  compactNavTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: C.navy900,
    textAlign: "center",
  },
  compactNavTitleDark: {
    color: "#f3eee3",
  },

  /* HERO — height는 Animated.Value로 제어 */
  hero: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: C.navy900,
  },

  /* ── PIN 텍스트 레이어 — HERO 아래 겹쳐서 항상 고정 표시 ── */
  heroPinLayer: {
    marginTop: -80,           // HERO 하단 80px 올려서 배경 위에 겹침
    marginBottom: 0,
    paddingHorizontal: 20,
    paddingBottom: 20,
    zIndex: 2,                // ProfileCard보다 위
  },
  heroName: {
    fontSize: 20,
    fontWeight: "700",
    color: C.cream50,
    lineHeight: 26,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
    marginBottom: 4,
  },
  heroSub: {
    fontSize: 12,
    fontWeight: "400",
    color: "rgba(250,248,245,0.88)",
    lineHeight: 18,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    marginBottom: 2,
  },
  heroAge: {
    fontSize: 11,
    fontWeight: "400",
    color: "rgba(250,248,245,0.72)",
    lineHeight: 16,
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  /* NAV floating */
  navBtn: {
    position: "absolute",
    width: NAV_BTN_SIZE,
    height: NAV_BTN_SIZE,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  navBtnLeft:  { left: 16 },
  navBtnRight: { right: 16 },

  /* ProfileCard */
  profileCard: {
    marginTop: 8,
    marginHorizontal: 16,
    padding: 20,
    backgroundColor: C.white,
    borderRadius: 2,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 14,
    shadowColor: "rgba(31,53,86,1)",
    shadowOpacity: 0.10,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  portraitWrap: {
    width: PORTRAIT_W,
    height: PORTRAIT_H,
    borderRadius: PORTRAIT_R,
    overflow: "hidden",
    marginTop: -32,
    flexShrink: 0,
    shadowColor: "rgba(31,53,86,1)",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  portrait: {
    width: "100%",
    height: "100%",
  },
  portraitEmpty: {
    width: "100%",
    height: "100%",
    backgroundColor: C.navy100,
    alignItems: "center",
    justifyContent: "center",
  },
  profileMeta: {
    flex: 1,
    paddingBottom: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "500",
    color: C.gold700,
    letterSpacing: 1.96,       // 0.14em × 14px ≈ 1.96
    textTransform: "uppercase",
    marginBottom: 4,
  },
  profileName: {
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 21.6,          // 18 × 1.2
    color: C.ink900,
    marginBottom: 3,
  },
  profileDate: {
    fontSize: 11,
    fontWeight: "400",
    lineHeight: 15.4,          // 11 × 1.4
    color: C.ink500,
  },

  /* StatsRow */
  statsRow: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: C.white,
    borderRadius: 2,
    flexDirection: "row",
    shadowColor: "rgba(31,53,86,1)",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  statCell: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 6,
  },
  statCellBorder: {
    borderLeftWidth: 1,
    borderLeftColor: "rgba(31,53,86,0.06)",
  },
  statLabel: {
    fontSize: 10,
    fontWeight: "400",
    color: C.ink400,
    marginBottom: 4,
    lineHeight: 10,
  },
  statNum: {
    fontSize: 18,
    fontWeight: "700",
    color: C.ink900,
    marginBottom: 2,
    lineHeight: 18,
  },
  statUnit: {
    fontSize: 10,
    fontWeight: "400",
    color: C.ink500,
    lineHeight: 10,
  },

  /* SegmentTabs */
  segmentWrap: {
    marginHorizontal: 8,
    marginTop: 4,
    marginBottom: 4,
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 8,
    paddingTop: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(31,53,86,0.10)",
  },
  segmentWrapDark: {
    borderBottomColor: "rgba(199,166,91,0.2)",
  },
  segmentBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    minWidth: 64,
    position: "relative",
  },
  segmentBtnActive: {
    backgroundColor: "transparent",
  },
  segmentUnderline: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: C.gold600,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: "500",
    color: C.ink500,
    lineHeight: 18,
  },
  segmentTextDark: {
    color: "rgba(243,238,227,0.45)",
  },
  segmentTextActive: {
    color: C.gold600,
    fontWeight: "700",
  },

  /* Guide tab */
  guideTab: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  guideCard: {
    backgroundColor: C.white,
    borderRadius: 2,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(199,166,91,0.28)",
  },
  guideTitle: {
    marginTop: 10,
    fontSize: 18,
    fontWeight: "700",
    color: C.navy900,
  },
  guideBody: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: C.ink500,
  },
  guideCta: {
    marginTop: 16,
    height: 46,
    borderRadius: 2,
    backgroundColor: C.navy900,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  guideCtaText: {
    color: C.white,
    fontWeight: "700",
    fontSize: 15,
  },

  /* FloatingCTA */
  fab: {
    position: "absolute",
    bottom: 90,           // 탭바(~56px) + 여유 34px — 탭바 위로 올림
    alignSelf: "center",
    backgroundColor: C.gold600,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 2,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "rgba(199,166,91,1)",
    shadowOpacity: 0.42,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    zIndex: 5,
  },
  fabText: {
    fontSize: 14,
    fontWeight: "600",
    color: C.white,
    marginLeft: 8,
    lineHeight: 14,
  },

  /* BookTab */
  bookContent: {
    padding: 16,
    paddingBottom: 100,
  },
  bookCard: {
    padding: 16,
    backgroundColor: C.white,
    borderRadius: 2,
    marginBottom: 10,
    shadowColor: "rgba(31,53,86,1)",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  bookCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 12,
    fontWeight: "600",
    color: C.white,
    lineHeight: 12,
  },
  bookCardMeta: {
    flex: 1,
  },
  bookCardName: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 15.6,
    color: C.ink900,
  },
  bookCardTime: {
    fontSize: 10,
    fontWeight: "400",
    color: C.ink400,
    marginTop: 2,
    lineHeight: 10,
  },
  bookCardBody: {
    fontSize: 13,
    fontWeight: "400",
    lineHeight: 21.45,         // 13 × 1.65
    color: C.ink700,
    paddingLeft: 38,           // avatar(30) + gap(8)
  },

  /* EmptyState */
  emptyWrap: {
    alignItems: "center",
    paddingTop: 60,
    paddingBottom: 40,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    fontWeight: "500",
    color: C.ink400,
  },

  /* LifeTab 업로드 버튼 — 2열 그리드, 아이콘 위 / 텍스트 아래 */
  lifeActions: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  lifeSubtitle: {
    fontSize: 15,
    fontWeight: "700",
    color: C.ink900,
    lineHeight: 22,
    marginBottom: 6,
  },
  lifeDateLine: {
    fontSize: 12,
    fontWeight: "500",
    color: C.gold600,
    lineHeight: 18,
    marginBottom: 12,
    letterSpacing: 0.2,
  },
  /* 셀룰러 영상 재생 힌트 */
  cellularHint: {
    position: "absolute",
    bottom: 56,
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 2,
    paddingHorizontal: 16,
    paddingVertical: 8,
    zIndex: 2,
  },
  cellularHintText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  /* 배경영상 처리 중 안내 */
  bgVideoProcessing: {
    width: "100%",
    fontSize: 13,
    color: C.gold600,
    marginTop: 4,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  lifeActionBtnDanger: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: "45%",
    maxWidth: "48%",
    minHeight: 76,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(194,84,80,0.35)",
    backgroundColor: "rgba(194,84,80,0.08)",
  },
  lifeActionBtn: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: "45%",
    maxWidth: "48%",
    minHeight: 76,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 10,
    backgroundColor: C.white,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.12)",
  },
  lifeActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: C.navy900,
    textAlign: "center",
    lineHeight: 18,
  },
  lifeActionTextGold: {
    color: C.gold600,
  },
  lifeActionTextDanger: {
    color: C.danger,
  },

  /* VideoTab */
  videoContent: {
    padding: 16,
    paddingBottom: 100,
  },
  playerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    paddingTop: Platform.OS === "ios" ? 54 : 36,
  },
  playerClose: {
    position: "absolute",
    top: Platform.OS === "ios" ? 54 : 36,
    right: 16,
    zIndex: 2,
    width: 44,
    height: 44,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  playerView: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#000",
  },
  videoCard: {
    backgroundColor: C.white,
    borderRadius: 2,
    overflow: "hidden",
    marginBottom: 10,
    shadowColor: "rgba(31,53,86,1)",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  videoThumb: {
    aspectRatio: 16 / 9,
    backgroundColor: C.navy700,
    alignItems: "center",
    justifyContent: "center",
  },
  videoPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 2,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
  videoInfo: {
    padding: 12,
  },
  videoTitle: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 16.9,
    color: C.ink900,
  },
  videoMeta: {
    fontSize: 11,
    fontWeight: "400",
    lineHeight: 14.3,
    color: C.ink400,
    marginTop: 2,
  },
  videoBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  videoBadgeText: {
    fontSize: 10,
    color: C.white,
    fontWeight: "600",
  },

  /* LifeTab */
  lifeContent: {
    padding: 16,
    paddingBottom: 100,
  },
  lifeCard: {
    padding: 20,
    backgroundColor: C.white,
    borderRadius: 2,
  },
  lifeBody: {
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 25.9,          // 14 × 1.85
    color: C.ink700,
    letterSpacing: -0.154,     // 14 × -0.011em
  },

  /* PhotoTab */
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    margin: 12,
    padding: 14,
    borderRadius: 2,
    gap: 8,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.gold600,
    backgroundColor: "rgba(199,166,91,0.06)",
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: C.gold600,
  },
  emptyAlbum: {
    alignItems: "center",
    padding: 48,
  },
  emptyAlbumText: {
    fontSize: 14,
    fontWeight: "700",
    color: C.ink400,
    marginTop: 12,
  },
  collage: {
    position: "relative",
  },
  collageCell: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: C.navy700,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  collageImg: {
    width: "100%",
    height: "100%",
  },
  collagePlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  badge: {
    position: "absolute",
    top: 5,
    left: 5,
    backgroundColor: "rgba(13,24,41,0.78)",
    borderRadius: 2,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  badgeText: {
    color: C.gold600,
    fontSize: 10,
    fontWeight: "900",
  },
  restoredChip: {
    position: "absolute",
    bottom: 5,
    right: 5,
    backgroundColor: "rgba(31,53,86,0.88)",
    borderRadius: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  restoredChipText: {
    color: C.gold400,
    fontSize: 9,
    fontWeight: "700",
  },

  /* 전체화면 뷰어 */
  viewerCaption: {
    position: "absolute",
    bottom: 57,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  viewerOrder: {
    color: C.gold600,
    fontSize: 14,
    fontWeight: "900",
  },
  viewerCaptionText: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 13,
  },
  viewerHint: {
    color: "rgba(255,255,255,0.3)",
    fontSize: 11,
    marginTop: 4,
  },
  viewerRestoreBtn: {
    position: "absolute",
    top: 56,
    right: 20,
    backgroundColor: C.gold600,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 2,
    zIndex: 2,
  },
  viewerRestoreText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
});
