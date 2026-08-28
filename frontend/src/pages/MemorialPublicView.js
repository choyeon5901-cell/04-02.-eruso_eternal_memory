/**
 * MemorialPublicView.js — 공개 추모관 (Design System v0.2)
 *
 * UI: PublicMemorial.jsx 핸드오프 기준 전면 재작성
 *   Sticky 글래스 헤더 → 560px 풀블리드 히어로 → Life Story →
 *   통계바 → 추모록 6카드 → 사진 모자이크 → CTA → 다크 풋터
 *
 * 비즈니스 로직 100% 유지:
 *   - fetchPublicRoom, BGM, AccessGate, GuestbookSection 변경 없음
 *   - handleCopyShareUrl, toggleBgm, toggleMute 변경 없음
 *   - admitted 게이트, loading/error 분기 변경 없음
 *
 * 색상: 모두 var(--eruso-*) 토큰 참조 (하드코드 금지)
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useLocation, useNavigate, useParams, Link } from "react-router-dom";
import {
  ShareNetwork, PencilLine, SpeakerHigh, SpeakerSlash,
  ArrowLeft, Heart, Images as ImagesIcon, BookOpen, House,
  Play, Pause, Flame, X, CaretDown, CaretUp, VideoCamera,
  CornersOut, CornersIn, MusicNotes,
} from "@phosphor-icons/react";
import API from "../api";
import { getCurrentUser, isAdmin, isFamilyMemberAccount, resolveHomePath } from "../auth";
import { getBackendAssetUrl } from "../config";
import IrusoLogo from "../components/eruso/IrusoLogo";
import FamilyMemorialTools from "../components/FamilyMemorialTools";
import "../App.css";
import {
  getPublicTemplateTheme,
  getPublicTemplateHeroImage,
  getPublicTemplateHeroVideo,
  getPublicTemplatePortraitFit,
  publicThemeCssVars,
  PUBLIC_TEMPLATE_IDS,
} from "../config/publicTemplates";
import FuneralNoticeCard from "../components/FuneralNoticeCard";
import SiteFooterGuideRow from "../components/SiteFooterGuideRow";
import SiteLegalLinks from "../components/SiteLegalLinks";
import MemorialTributeActions, { tributeCountsFromRoom } from "../components/MemorialTributeActions";
import { getFuneralNoticePublic } from "../api/funeralNotice";

function isFromAdminConsole() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("from") === "admin";
}

function isFromWallView() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("from") === "wall";
}

/** YouTube watch/embed/shorts/youtu.be → 11자 ID */
function parseYoutubeId(url) {
  const raw = String(url || "").trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const host = (u.hostname || "").replace(/^www\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0] || "";
      return /^[\w-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const v = u.searchParams.get("v");
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") {
        const id = parts[1] || "";
        return /^[\w-]{11}$/.test(id) ? id : null;
      }
    }
  } catch { /* fall through */ }
  const m = raw.match(
    /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i,
  );
  return m ? m[1] : null;
}

function resolveDeceasedMediaSrc(fileUrl) {
  const raw = String(fileUrl || "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return getBackendAssetUrl(raw);
}

/** 업로드·유튜브 URL 등 기술 문자열인지 — 방문자 UI에 노출하지 않음 */
function isTechnicalMediaLabel(value) {
  const t = String(value || "").trim();
  if (!t) return true;
  if (/^https?:\/\//i.test(t)) return true;
  if (/^www\./i.test(t)) return true;
  if (/youtu\.?be|youtube\.com/i.test(t)) return true;
  if (/^URL\s*(영상|음성)?$/i.test(t)) return true;
  if (/\/uploads\//i.test(t)) return true;
  if (/\.(mp4|webm|mov|m4v|mkv|mp3|m4a|wav)(\?|#|$)/i.test(t) && /[\\/]/.test(t)) return true;
  if (t.length > 72 && /\//.test(t)) return true;
  return false;
}

/** 방문자용 고인 영상·음성 제목 — URL/파일경로 숨김 */
function friendlyDeceasedVideoTitle(media, deceasedName) {
  const isAudio = String(media?.media_type || "").toLowerCase() === "audio";
  for (const c of [media?.title, media?.file_name]) {
    const t = String(c || "").trim();
    if (t && !isTechnicalMediaLabel(t)) return t;
  }
  const name = String(deceasedName || "")
    .trim()
    .replace(/^故\s*/u, "")
    .replace(/^고\s*/u, "");
  if (name) return isAudio ? `故 ${name}님의 음성` : `故 ${name}님의 영상`;
  return isAudio ? "추모 음성" : "추모 영상";
}

function isDeceasedAudioMedia(media) {
  return String(media?.media_type || "").toLowerCase() === "audio";
}

/** YouTube IFrame API — 한 번만 로드 (음량·종료 이벤트용) */
let youtubeIframeApiPromise = null;
function loadYoutubeIframeApi() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(window.YT);
  }
  if (youtubeIframeApiPromise) return youtubeIframeApiPromise;
  youtubeIframeApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (ok && window.YT && typeof window.YT.Player === "function") resolve(window.YT);
      else reject(new Error("YouTube IFrame API unavailable"));
    };
    window.onYouTubeIframeAPIReady = () => {
      try {
        if (typeof prevReady === "function") prevReady();
      } catch { /* ignore */ }
      finish(true);
    };
    if (!document.getElementById("youtube-iframe-api")) {
      const tag = document.createElement("script");
      tag.id = "youtube-iframe-api";
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      tag.onerror = () => finish(false);
      (document.head || document.body).appendChild(tag);
    }
    const poll = window.setInterval(() => {
      if (window.YT && typeof window.YT.Player === "function") {
        window.clearInterval(poll);
        finish(true);
      }
    }, 40);
    window.setTimeout(() => {
      window.clearInterval(poll);
      finish(false);
    }, 12000);
  }).catch((err) => {
    youtubeIframeApiPromise = null;
    throw err;
  });
  return youtubeIframeApiPromise;
}

function clampVolumePercent(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 80;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * 고인 영상 YouTube — controls 숨김 + 하단 약간 크롭(더보기/추천 최소화)
 * + IFrame API로 음량. 이동/리사이즈와 무관하게 videoId만 바뀌면 재생성.
 */
function DeceasedYoutubeEmbed({ videoId, title, mediaBlocked, volume, muted }) {
  const shellRef = useRef(null);
  const mountRef = useRef(null);
  const playerRef = useRef(null);
  const volumeRef = useRef({ volume, muted });
  const [ended, setEnded] = useState(false);
  /* 하단 크롬만 살짝 가림 — 과한 크롭은 영상 하단이 잘려 보임 */
  const BOTTOM_CROP = 0.045;

  volumeRef.current = { volume, muted };

  const applyVolume = useCallback((player) => {
    if (!player || typeof player.setVolume !== "function") return;
    const v = clampVolumePercent(volumeRef.current.volume);
    try {
      if (volumeRef.current.muted || v === 0) {
        player.mute();
      } else {
        player.unMute();
        player.setVolume(v);
      }
    } catch { /* ignore */ }
  }, []);

  const fitPlayer = useCallback((player) => {
    const mount = mountRef.current;
    if (!mount || !player) return;
    const w = Math.max(1, Math.round(mount.clientWidth));
    const h = Math.max(1, Math.round(mount.clientHeight));
    try {
      if (typeof player.setSize === "function") player.setSize(w, h);
    } catch { /* ignore */ }
    try {
      const iframe = typeof player.getIframe === "function" ? player.getIframe() : null;
      if (iframe) {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
        iframe.style.border = "0";
        iframe.style.display = "block";
      }
    } catch { /* ignore */ }
  }, []);

  const injectFallbackIframe = useCallback((videoIdArg) => {
    const mount = mountRef.current;
    if (!mount || !videoIdArg) return;
    const origin =
      typeof window !== "undefined" ? encodeURIComponent(window.location.origin) : "";
    const src =
      `https://www.youtube.com/embed/${videoIdArg}`
      + `?autoplay=1&rel=0&modestbranding=1&playsinline=1`
      + `&controls=0&iv_load_policy=3&fs=0&disablekb=1&origin=${origin}`;
    mount.innerHTML = "";
    const iframe = document.createElement("iframe");
    iframe.title = title || "고인 영상";
    iframe.src = src;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;border:0;";
    mount.appendChild(iframe);
  }, [title]);

  useEffect(() => {
    let cancelled = false;
    let player = null;
    let ro = null;
    setEnded(false);
    const mount = mountRef.current;
    if (!mount || !videoId) return undefined;

    mount.innerHTML = "";
    const target = document.createElement("div");
    target.style.width = "100%";
    target.style.height = "100%";
    mount.appendChild(target);

    (async () => {
      try {
        const YT = await loadYoutubeIframeApi();
        if (cancelled || !mountRef.current) return;
        const w = Math.max(1, Math.round(mount.clientWidth));
        const h = Math.max(1, Math.round(mount.clientHeight));
        player = new YT.Player(target, {
          videoId,
          width: w,
          height: h,
          playerVars: {
            autoplay: 1,
            controls: 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            iv_load_policy: 3,
            fs: 0,
            disablekb: 1,
            origin: typeof window !== "undefined" ? window.location.origin : undefined,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              playerRef.current = ev.target;
              applyVolume(ev.target);
              fitPlayer(ev.target);
              try { ev.target.playVideo(); } catch { /* ignore */ }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const st = ev?.data;
              if (st === YT.PlayerState.ENDED) setEnded(true);
              else if (st === YT.PlayerState.PLAYING || st === YT.PlayerState.BUFFERING) {
                setEnded(false);
              }
            },
            onError: () => {
              if (cancelled) return;
              try {
                if (player && typeof player.destroy === "function") player.destroy();
              } catch { /* ignore */ }
              playerRef.current = null;
              injectFallbackIframe(videoId);
            },
          },
        });
        playerRef.current = player;
        if (typeof ResizeObserver !== "undefined" && shellRef.current) {
          ro = new ResizeObserver(() => {
            if (!cancelled) fitPlayer(playerRef.current);
          });
          ro.observe(shellRef.current);
        }
      } catch (err) {
        console.warn("YouTube embed API failed, falling back to iframe", err);
        if (!cancelled) injectFallbackIframe(videoId);
      }
    })();

    return () => {
      cancelled = true;
      try { ro?.disconnect?.(); } catch { /* ignore */ }
      playerRef.current = null;
      try {
        if (player && typeof player.destroy === "function") player.destroy();
      } catch { /* ignore */ }
      if (mountRef.current) mountRef.current.innerHTML = "";
    };
  }, [videoId, applyVolume, fitPlayer, injectFallbackIframe]);

  useEffect(() => {
    applyVolume(playerRef.current);
  }, [volume, muted, applyVolume]);

  const replay = () => {
    setEnded(false);
    const p = playerRef.current;
    try {
      if (p && typeof p.seekTo === "function") p.seekTo(0, true);
      if (p && typeof p.playVideo === "function") p.playVideo();
    } catch { /* ignore */ }
  };

  return (
    <div
      ref={shellRef}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: "#000",
        pointerEvents: mediaBlocked ? "none" : "auto",
      }}
    >
      <div
        ref={mountRef}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: `${100 / (1 - BOTTOM_CROP)}%`,
        }}
      />
      {/* 잔여 하단 크롬 클릭만 막음 — 그라데이션은 약하게 (잘린 느낌 완화) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: `${Math.max(8, Math.round(BOTTOM_CROP * 100))}%`,
          background: "transparent",
          pointerEvents: "auto",
          zIndex: 1,
        }}
      />
      {ended && (
        <button
          type="button"
          onClick={replay}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 2,
            border: 0,
            margin: 0,
            padding: 0,
            cursor: "pointer",
            background: "rgba(0,0,0,0.72)",
            color: "#F5F1E8",
            fontSize: 15,
            fontWeight: 600,
            fontFamily: "inherit",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          다시 보기
        </button>
      )}
    </div>
  );
}

/** 인히어로: 패널 기본 너비 — 크게 보이되 드래그 이동 여유 확보 */
function getDefaultDeceasedPanelWidth(heroWidth, heroHeight) {
  const hw = Math.max(
    1,
    Number(heroWidth) || (typeof window !== "undefined" ? window.innerWidth : 640),
  );
  const hh = Math.max(
    1,
    Number(heroHeight) || (typeof window !== "undefined" ? window.innerHeight : 720),
  );
  // 가로: 양옆 합 40px+ 이동 여유 · 세로: 제목바(~48) + 16:9 영상 + 여백
  const maxByW = Math.max(200, hw - 40);
  const maxByH = Math.max(200, (hh - 100) * (16 / 9));
  const ideal = hw * 0.78;
  return Math.round(Math.min(ideal, maxByW, maxByH, 640));
}

/** 인히어로 패널 너비 — 히어로 안쪽만 제한 */
function clampDeceasedPanelWidth(width, heroWidth) {
  const hw = Math.max(
    1,
    Number(heroWidth) || (typeof window !== "undefined" ? window.innerWidth : 640),
  );
  const min = Math.min(160, Math.floor(hw * 0.4));
  // 리사이즈 최댓값도 이동 여유 40px 유지
  const max = Math.max(min, hw - 40);
  return Math.round(Math.min(max, Math.max(min, Number(width) || min)));
}

/** 영정(작은 틀) 너비 — 3:4, 히어로 안에 들어가게 */
function clampPortraitWidth(width, heroWidth, heroHeight) {
  const hw = Number(heroWidth) || (typeof window !== "undefined" ? window.innerWidth : 640);
  const hh = Number(heroHeight) || (typeof window !== "undefined" ? window.innerHeight : 720);
  const min = 56;
  const maxByW = hw * 0.78;
  const maxByH = (hh * 0.78) * (3 / 4);
  const max = Math.max(min, Math.min(420, maxByW, maxByH));
  return Math.round(Math.min(max, Math.max(min, Number(width) || min)));
}

/** 인히어로 리사이즈 핸들 — 상하좌우 + 모서리 (터치 영역 넉넉히) */
function getDeceasedResizeHandleStyle(edge) {
  const EDGE = 22;
  const CORNER = 28;
  const base = { background: "transparent", boxSizing: "border-box" };
  switch (edge) {
    case "n":
      return { ...base, top: 0, left: CORNER, right: CORNER, height: EDGE, cursor: "ns-resize" };
    case "s":
      return { ...base, bottom: 0, left: CORNER, right: CORNER, height: EDGE, cursor: "ns-resize" };
    case "e":
      return { ...base, right: 0, top: CORNER, bottom: CORNER, width: EDGE, cursor: "ew-resize" };
    case "w":
      return { ...base, left: 0, top: CORNER, bottom: CORNER, width: EDGE, cursor: "ew-resize" };
    case "ne":
      return { ...base, top: 0, right: 0, width: CORNER, height: CORNER, cursor: "nesw-resize" };
    case "nw":
      return { ...base, top: 0, left: 0, width: CORNER, height: CORNER, cursor: "nwse-resize" };
    case "se":
      return {
        ...base,
        bottom: 0,
        right: 0,
        width: CORNER,
        height: CORNER,
        cursor: "nwse-resize",
        background: "linear-gradient(135deg, transparent 42%, rgba(0,0,0,0.35) 100%)",
        borderRadius: "0 0 11px 0",
        color: "rgba(245,241,232,0.88)",
        display: "inline-flex",
        alignItems: "flex-end",
        justifyContent: "flex-end",
      };
    case "sw":
      return { ...base, bottom: 0, left: 0, width: CORNER, height: CORNER, cursor: "nesw-resize" };
    default:
      return base;
  }
}

function portraitPointerDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 인히어로: 패널 기본 위치 — 히어로 % (좌상단 기준), 가로 가운데 */
function getDefaultDeceasedPanelPos(heroWidth, panelWidth) {
  const hw = Number(heroWidth) || (typeof window !== "undefined" ? window.innerWidth : 640);
  const pw = clampDeceasedPanelWidth(
    panelWidth || getDefaultDeceasedPanelWidth(hw),
    hw,
  );
  const left = Math.max(0, ((hw - pw) / 2 / hw) * 100);
  return { left, top: 8 };
}

/** 음성 패널 — 영상과 겹치지 않게 하단 쪽 */
function getDefaultAudioPanelWidth(heroWidth) {
  const hw = Math.max(
    1,
    Number(heroWidth) || (typeof window !== "undefined" ? window.innerWidth : 640),
  );
  return Math.round(Math.min(360, Math.max(220, hw * 0.55)));
}

function getDefaultAudioPanelPos(heroWidth, panelWidth) {
  const hw = Math.max(
    1,
    Number(heroWidth) || (typeof window !== "undefined" ? window.innerWidth : 640),
  );
  const pw = Math.min(hw - 24, Number(panelWidth) || getDefaultAudioPanelWidth(hw));
  const left = Math.max(0, ((hw - pw) / 2 / hw) * 100);
  return { left, top: 62 };
}

/** 패널이 히어로 밖으로 나가지 않도록 % 좌표 클램프 */
function clampDeceasedPanelPos(pos, panelWidth, heroWidth, heroHeight) {
  const hw = Math.max(1, Number(heroWidth) || 1);
  const hh = Math.max(1, Number(heroHeight) || 1);
  const pw = clampDeceasedPanelWidth(panelWidth, hw);
  // 제목바(~48) + 16:9 영상
  const ph = 48 + pw * (9 / 16);
  const maxLeft = Math.max(0, ((hw - pw) / hw) * 100);
  const maxTop = Math.max(0, ((hh - ph) / hh) * 100);
  const left = typeof pos?.left === "number" ? pos.left : getDefaultDeceasedPanelPos(hw, pw).left;
  const top = typeof pos?.top === "number" ? pos.top : 8;
  return {
    left: Math.min(maxLeft, Math.max(0, left)),
    top: Math.min(maxTop, Math.max(0, top)),
  };
}

/** 예전 뷰포트 px 좌표가 남아 있으면 인히어로 % 로 리셋 */
function normalizeInHeroPanelPos(pos, heroWidth, panelWidth) {
  if (!pos || typeof pos.left !== "number" || typeof pos.top !== "number") {
    return getDefaultDeceasedPanelPos(heroWidth, panelWidth);
  }
  if (pos.left > 100 || pos.top > 100 || pos.left < 0 || pos.top < 0) {
    return getDefaultDeceasedPanelPos(heroWidth, panelWidth);
  }
  return pos;
}

/**
 * 홈 경로
 * - 관리자 미리보기(?from=admin) → /admin/home
 * - 분할보기에서 진입(?from=wall) → /memorials/wall
 * - 로그인 사용자 → /home
 * - 비회원 → 게스트 추모관 찾기
 */
function getAppHomePath() {
  if (isFromAdminConsole()) {
    return resolveHomePath({ adminContext: true });
  }
  if (isFromWallView()) {
    const split = new URLSearchParams(window.location.search).get("split") || "16";
    const page = new URLSearchParams(window.location.search).get("wallPage");
    const qs = new URLSearchParams({ split: String(split) });
    if (page != null && page !== "") qs.set("page", String(page));
    return `/memorials/wall?${qs.toString()}`;
  }
  const userSession = getCurrentUser({ context: "user" });
  if (userSession) return "/home";
  const adminOnly = getCurrentUser({ context: "admin" });
  if (adminOnly && isAdmin(adminOnly)) return "/admin/home";
  return "/login?guest=1";
}

function getHomeDestinationLabel() {
  if (isFromAdminConsole()) return "관리 홈";
  if (isFromWallView()) return "분할 보기";
  if (getCurrentUser({ context: "user" })) return "홈";
  if (getCurrentUser({ context: "admin" }) && isAdmin(getCurrentUser({ context: "admin" }))) {
    return "관리 홈";
  }
  return "추모관 찾기";
}

const HERO_ANIM_MS_DEFAULT = 960;
const HERO_ANIM_MS_MIN = 820;
const HERO_ANIM_MS_MAX = 1300;
/* 슬라이딩 도어용 — CSS fallback */
const HERO_EASE = "cubic-bezier(0.45, 0.05, 0.25, 1)";
const HERO_FLICK_VX = 1100; /* px/s — 너무 쉽게 플릭 확정되지 않게 */
const HERO_SAMPLE_MS = 110;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

/** iOS rubber-band (약하게) */
function rubberBand(offset, dimension) {
  const d = Math.max(dimension, 1);
  const c = 0.28;
  return (offset * d * c) / (d + c * Math.abs(offset));
}

function projectProgress(progress, velocityPxPerSec, travelPx) {
  const travel = Math.max(travelPx, 1);
  /* 관성 예측을 약하게 — 속도만으로 경박하게 확정되지 않게 */
  const projected = progress + (velocityPxPerSec * 0.1) / travel;
  return clamp(projected, -0.08, 1.08);
}

function durationFromVelocity(distancePx, velocityPxPerSec) {
  /* 빠른 제스처여도 하한을 높게 잡아 슬로우·소프트 유지 */
  const v = Math.max(Math.abs(velocityPxPerSec), 220);
  const ms = (Math.abs(distancePx) / v) * 1000 * 1.55;
  return Math.round(clamp(ms, HERO_ANIM_MS_MIN, HERO_ANIM_MS_MAX));
}

/** easeInOutCubic — 펼침·접기 공통 (문처럼 부드럽게) */
function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - ((-2 * t + 2) ** 3) / 2;
}

/** 히어로 배경 — 다른 템플릿과 동일하게 cover로 화면을 채움 */
function PublicHeroBackground({ heroImage, theme }) {
  /* 항상 absolute — fixed면 접기 모핑 중 배경만 뷰포트에 남아 ‘화면 전환’처럼 보임 */
  return (
    <>
      <div
        aria-hidden
        className="public-hero-bg-fill"
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 0,
          background: theme.navy,
          pointerEvents: "none",
        }}
      />
      <img
        src={heroImage}
        alt=""
        aria-hidden
        className="public-hero-bg-image"
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: "center center",
          pointerEvents: "none",
        }}
      />
    </>
  );
}

/** 액자 템플릿: CSS contain plane — 전체화면 전환에도 슬롯이 틀에 고정 */
function PublicHeroFrameStage({
  heroImage,
  theme,
  imageAspect,
  slot,
  portraitImage,
  portraitAlt,
  portraitCovering,
  portraitPos,
  portraitSize,
  portraitDragging,
  portraitResizing,
  onPortraitPointerDown,
  onPortraitClick,
  onPortraitResizePointerDown,
}) {
  const aspect = imageAspect || 3 / 4;
  // 초상화는 stage 직속 한 개 — nested↔covering 클래스만 바꿔 CSS로 모핑
  const stageVars = {
    "--plane-aspect": aspect,
    ...(slot
      ? {
          "--slot-x": slot.x,
          "--slot-y": slot.y,
          "--slot-w": slot.w,
          "--slot-h": slot.h,
          "--slot-cx": slot.x + slot.w / 2,
          "--slot-cy": slot.y + slot.h / 2,
        }
      : null),
  };
  const freePos = !portraitCovering && portraitPos;
  const freeSize = !portraitCovering && portraitSize?.width;
  const portraitStyle = {
    ...(freePos
      ? {
          "--portrait-left": `${portraitPos.left}%`,
          "--portrait-top": `${portraitPos.top}%`,
        }
      : null),
    ...(freeSize
      ? { "--portrait-w": `${portraitSize.width}px` }
      : null),
  };

  return (
    <div
      className="public-hero-stage"
      style={stageVars}
      aria-hidden={!portraitImage}
    >
      <div
        aria-hidden
        className="public-hero-bg-fill"
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 0,
          background: theme.navy,
          pointerEvents: "none",
        }}
      />
      <div className="public-hero-plane">
        <img
          src={heroImage}
          alt=""
          aria-hidden
          className="public-hero-bg-image public-hero-bg-image--plane"
          draggable={false}
        />
      </div>
      {portraitImage ? (
        <div
          role="button"
          tabIndex={0}
          data-hero-portrait
          data-portrait-mode="frame"
          data-hero-interactive
          className={`public-template-portrait is-frame-fit is-frame-slot${
            portraitCovering ? " is-covering" : " is-nested"
          }${freePos ? " is-free-pos" : ""}${freeSize ? " is-free-size" : ""}${
            portraitDragging || portraitResizing ? " is-dragging" : ""
          }`}
          style={Object.keys(portraitStyle).length ? portraitStyle : undefined}
          aria-pressed={!!portraitCovering}
          aria-label={
            portraitCovering
              ? "사진 원래 크기로"
              : "사진을 크게 보기 · 드래그로 이동 · 두 손가락으로 확대·축소 · 가장자리로 크기"
          }
          title={
            portraitCovering
              ? "다시 클릭하면 원래 위치로"
              : "클릭=크게 · 드래그=이동 · 핀치=크기 · 가장자리=크기"
          }
          onClick={onPortraitClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onPortraitClick?.(e);
            }
          }}
          onPointerDown={onPortraitPointerDown}
        >
          <img src={portraitImage} alt={portraitAlt || "고인"} draggable={false} />
          {!portraitCovering ? (
            <PortraitResizeHandles onPointerDown={onPortraitResizePointerDown} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PortraitResizeHandles({ onPointerDown }) {
  return (
    <>
      {["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((edge) => (
        <div
          key={edge}
          data-portrait-resize={edge}
          role="separator"
          aria-orientation={edge === "n" || edge === "s" ? "horizontal" : "vertical"}
          aria-label={`영정 크기 조절 (${edge})`}
          title="드래그하여 크기 조절"
          onPointerDown={(ev) => onPointerDown?.(ev, edge)}
          onClick={(ev) => {
            ev.preventDefault();
            ev.stopPropagation();
          }}
          style={{
            position: "absolute",
            margin: 0,
            padding: 0,
            border: 0,
            zIndex: 6,
            pointerEvents: "auto",
            touchAction: "none",
            ...getDeceasedResizeHandleStyle(edge),
          }}
        >
          {edge === "se" ? (
            <svg
              width="10"
              height="10"
              viewBox="0 0 12 12"
              aria-hidden
              style={{ display: "block", margin: "0 5px 5px 0", opacity: 0.85 }}
            >
              <path d="M9.5 1.5 L1.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M10.5 5 L5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M10.5 8.5 L8.5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          ) : null}
        </div>
      ))}
    </>
  );
}

/* ── 네비 카드 버튼 공통 스타일 ── */
const NAV_CARD = {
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

/* ── 유틸 ── */
function getPublicShareUrl(roomId) {
  return `${window.location.origin}/memorial/${roomId}/view`;
}
function getImageSrc(imageUrl) {
  return getBackendAssetUrl(imageUrl);
}

/* ── 디자인 토큰 (CSS 변수 참조) ── */
const T = {
  cream:   "var(--eruso-cream-50)",
  paper:   "var(--eruso-paper)",
  navy900: "var(--eruso-navy-900)",
  navy700: "var(--eruso-navy-700)",
  navy100: "var(--eruso-navy-100)",
  gold600: "var(--eruso-gold-600)",
  gold700: "var(--eruso-gold-700)",
  gold100: "var(--eruso-gold-100)",
  ink900:  "var(--eruso-ink-900)",
  ink600:  "var(--eruso-ink-600)",
  ink500:  "var(--eruso-ink-500)",
  ink400:  "var(--eruso-ink-400)",
  ink200:  "var(--eruso-ink-200)",
  danger:  "var(--eruso-danger)",
  font:    "var(--eruso-font-sans)",
  rSm:     "var(--eruso-r-sm)",
  rLg:     "var(--eruso-r-lg)",
  rFull:   "var(--eruso-r-full)",
  shadowMd:"var(--eruso-shadow-md)",
  shadowLg:"var(--eruso-shadow-lg)",
};

/* ══════════════════════════════════════════
   방명록 컴포넌트 — 비즈니스 로직 유지, UI만 토큰 적용
══════════════════════════════════════════ */
const RELATIONS = ["가족", "친구", "동료", "이웃", "지인", "기타"];

function normalizeGuestbookList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.messages)) return data.messages;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function GuestbookSection({
  roomId,
  messages = [],
  onMessagesChange,
  variant = "page", // page | panel
  forceShowForm = false,
}) {
  const [loading,    setLoading]    = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm,   setShowForm]   = useState(!!forceShowForm);
  const [success,    setSuccess]    = useState(false);
  const [error,      setError]      = useState("");
  const [guestName,  setGuestName]  = useState("");
  const [relation,   setRelation]   = useState("가족");
  const [msgText,    setMsgText]    = useState("");
  const [showAll,    setShowAll]    = useState(false);
  const formRef = useRef(null);
  const isPanel = variant === "panel";

  useEffect(() => {
    if (forceShowForm) setShowForm(true);
  }, [forceShowForm]);

  const loadMessages = useCallback(async () => {
    if (!roomId) return;
    try {
      setLoading(true);
      const res = await API.get(`/memorial-rooms/${roomId}/guestbook`);
      const msgs = normalizeGuestbookList(res.data);
      onMessagesChange?.(msgs);
    } catch {
      onMessagesChange?.([]);
    } finally {
      setLoading(false);
    }
  }, [roomId, onMessagesChange]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!guestName.trim()) { setError("성함을 입력해 주세요."); return; }
    if (!msgText.trim())   { setError("메시지를 입력해 주세요."); return; }
    try {
      setSubmitting(true);
      await API.post(`/memorial-rooms/${roomId}/guestbook`, {
        guest_name: guestName.trim(), message: msgText.trim(), relationship: relation,
      });
      setGuestName(""); setMsgText(""); setRelation("가족");
      setSuccess(true);
      // 패널에서는 등록 버튼·폼을 유지해 바로 다시 쓸 수 있게
      if (!isPanel) setShowForm(false);
      await loadMessages();
      setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      setError(err?.response?.data?.detail || "등록 중 오류가 발생했습니다.");
    } finally { setSubmitting(false); }
  };

  /** 패널: 성함 등 한 줄 입력에서 Enter로 폼이 제출·닫히지 않게 */
  const stopEnterSubmit = (e) => {
    if (e.key !== "Enter") return;
    if (e.target?.tagName === "TEXTAREA") return;
    e.preventDefault();
    e.stopPropagation();
  };

  /* 아바타 색상 팔레트 */
  const AVATAR_COLORS = ["#A68EC7","#8BA888","#C9A0A0","#C9A961","#4A6B96","#D4A24C"];
  const listLimit = isPanel ? 4 : (showAll ? messages.length : 6);

  const formFields = (
    <>
      <div className="public-guestbook-form-row" style={{
        display: "grid",
        gridTemplateColumns: isPanel ? "1fr" : "1fr 1fr",
        gap: isPanel ? 10 : 16,
        marginBottom: isPanel ? 10 : 16,
      }}>
        <label>
          <span style={{
            fontSize: 12, fontWeight: 500,
            color: isPanel ? "rgba(245,241,232,0.75)" : T.ink600,
            display: "block", marginBottom: 6, fontFamily: T.font,
          }}>
            성함 <span style={{ color: T.gold600 }}>*</span>
          </span>
          <input type="text" value={guestName} onChange={e => setGuestName(e.target.value)}
            placeholder="예: 홍길동" maxLength={50}
            autoComplete="name"
            inputMode="text"
            onKeyDown={isPanel ? stopEnterSubmit : undefined}
            style={{
              width: "100%", padding: "11px 14px", fontSize: 16,
              border: isPanel ? "1px solid rgba(255,255,255,0.28)" : `1px solid ${T.ink200}`,
              borderRadius: T.rSm,
              /* 전역 입력 배경 흰색 통일 — 글자색도 어두운 잉크로 맞춤 */
              background: "#ffffff",
              color: T.ink900,
              boxSizing: "border-box",
              fontFamily: T.font, letterSpacing: "-0.011em",
              outline: "none",
              touchAction: "manipulation",
              userSelect: "text",
              WebkitUserSelect: "text",
              pointerEvents: "auto",
            }}
          />
        </label>
        <label>
          <span style={{
            fontSize: 12, fontWeight: 500,
            color: isPanel ? "rgba(245,241,232,0.75)" : T.ink600,
            display: "block", marginBottom: 6, fontFamily: T.font,
          }}>
            고인과의 관계
          </span>
          <select value={relation} onChange={e => setRelation(e.target.value)}
            style={{
              width: "100%", padding: "11px 14px", fontSize: 16,
              border: isPanel ? "1px solid rgba(255,255,255,0.28)" : `1px solid ${T.ink200}`,
              borderRadius: T.rSm,
              background: "#ffffff",
              color: T.ink900,
              boxSizing: "border-box", cursor: "pointer",
              fontFamily: T.font,
              touchAction: "manipulation",
              pointerEvents: "auto",
            }}>
            {RELATIONS.map(r => <option key={r} value={r} style={{ color: T.ink900, background: "#fff" }}>{r}</option>)}
          </select>
        </label>
      </div>
      <label style={{ display: "block", marginBottom: isPanel ? 4 : 14 }}>
        <span style={{
          fontSize: 12, fontWeight: 500,
          color: isPanel ? "rgba(245,241,232,0.75)" : T.ink600,
          display: "block", marginBottom: 6, fontFamily: T.font,
        }}>
          추모 메시지 <span style={{ color: T.gold600 }}>*</span>
        </span>
        <textarea value={msgText} onChange={e => setMsgText(e.target.value)}
          placeholder="고인에 대한 따뜻한 추모의 말씀을 남겨 주세요."
          maxLength={1000} rows={isPanel ? 4 : 4}
          style={{
            width: "100%", padding: "11px 14px", fontSize: 16,
            border: isPanel ? "1px solid rgba(255,255,255,0.28)" : `1px solid ${T.ink200}`,
            borderRadius: T.rSm,
            background: "#ffffff",
            color: T.ink900,
            resize: isPanel ? "vertical" : "vertical", boxSizing: "border-box",
            lineHeight: 1.7, fontFamily: T.font, letterSpacing: "-0.011em",
            outline: "none",
            minHeight: isPanel ? 96 : undefined,
            touchAction: "manipulation",
            userSelect: "text",
            WebkitUserSelect: "text",
            pointerEvents: "auto",
          }}
        />
        <span style={{
          fontSize: 12,
          color: isPanel ? "rgba(245,241,232,0.5)" : T.ink400,
          display: "block",
          textAlign: "right",
          marginTop: 4,
          fontFamily: T.font,
        }}>
          {msgText.length} / 1000
        </span>
      </label>
    </>
  );

  const submitBar = (
    <div style={{
      display: "flex",
      flexDirection: "column",
      gap: 8,
      clear: "both",
      ...(isPanel ? {
        flexShrink: 0,
        paddingTop: 10,
        borderTop: "1px solid rgba(255,255,255,0.14)",
        background: "linear-gradient(180deg, rgba(12,14,20,0.2), rgba(12,14,20,0.95))",
      } : {}),
    }}>
      {error && (
        <p style={{
          color: isPanel ? "#FECACA" : T.danger, fontSize: 13, margin: 0,
          padding: "8px 14px",
          background: "rgba(194,84,80,0.16)",
          borderRadius: T.rSm, fontFamily: T.font,
        }}>{error}</p>
      )}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        {!isPanel && (
          <button type="button" onClick={() => { setShowForm(false); setError(""); }} disabled={submitting}
            style={{
              padding: "10px 20px", background: "transparent",
              border: `1px solid ${T.ink200}`, borderRadius: T.rSm,
              fontSize: 14, cursor: "pointer", color: T.ink500, fontFamily: T.font,
            }}>취소</button>
        )}
        <button type="submit" disabled={submitting}
          style={{
            padding: isPanel ? "14px 24px" : "10px 24px",
            minHeight: isPanel ? 52 : undefined,
            background: submitting ? T.ink400 : (isPanel ? T.gold600 : T.navy700),
            color: isPanel ? "#1A1613" : "#fff",
            border: "none",
            borderRadius: isPanel ? 12 : T.rSm,
            fontSize: isPanel ? 16 : 14,
            fontWeight: 800,
            cursor: submitting ? "not-allowed" : "pointer",
            fontFamily: T.font,
            width: isPanel ? "100%" : undefined,
            boxShadow: isPanel ? "0 8px 20px rgba(199,166,91,0.35)" : undefined,
            letterSpacing: "-0.02em",
          }}>
          {submitting ? "등록 중…" : "메시지 등록"}
        </button>
      </div>
    </div>
  );

  const formBlock = showForm && (
    isPanel ? (
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onKeyDown={stopEnterSubmit}
        className="public-guestbook-form public-guestbook-form--panel"
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          margin: 0,
          padding: 0,
          background: "transparent",
          border: "none",
          boxShadow: "none",
        }}
      >
        <div style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          padding: "4px 2px 8px",
        }}>
          {formFields}
        </div>
        {submitBar}
      </form>
    ) : (
      <form ref={formRef} onSubmit={handleSubmit} className="public-guestbook-form" style={{
        background: "#fff", borderRadius: T.rLg, padding: 28,
        boxShadow: T.shadowMd, marginBottom: 36,
        border: `1px solid ${T.ink200}`,
      }}>
        {formFields}
        {submitBar}
      </form>
    )
  );

  const listBlock = loading ? (
    <div style={{
      textAlign: "center", padding: isPanel ? 20 : 40,
      color: isPanel ? "rgba(245,241,232,0.55)" : T.ink400,
      fontFamily: T.font,
    }}>
      불러오는 중…
    </div>
  ) : messages.length === 0 ? (
    <div style={{
      textAlign: "center", padding: isPanel ? "20px 12px" : "40px 24px",
      color: isPanel ? "rgba(245,241,232,0.6)" : T.ink400,
      background: isPanel ? "rgba(255,255,255,0.06)" : T.cream,
      borderRadius: T.rLg,
      border: isPanel ? "1px dashed rgba(255,255,255,0.2)" : `1px dashed ${T.ink200}`,
      fontFamily: T.font,
      fontSize: isPanel ? 13 : undefined,
    }}>
      아직 추모 메시지가 없습니다. 첫 메시지를 남겨 주세요.
    </div>
  ) : (
    <div className="public-guestbook-grid" style={{
      display: "grid",
      gridTemplateColumns: isPanel ? "1fr" : "repeat(auto-fill, minmax(280px, 1fr))",
      gap: isPanel ? 10 : 16,
      minWidth: 0,
    }}>
      {messages.slice(0, listLimit).map((m, i) => (
        <article key={m.id} className="public-guestbook-card" style={{
          padding: isPanel ? 14 : 20,
          background: isPanel ? "rgba(255,255,255,0.08)" : "#fff",
          borderRadius: T.rLg,
          boxShadow: isPanel ? "none" : "0 4px 14px rgba(31,53,86,0.06)",
          border: isPanel ? "1px solid rgba(255,255,255,0.14)" : `1px solid ${T.ink200}`,
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10, minWidth: 0 }}>
            <div style={{
              width: 32, height: 32, borderRadius: "50%",
              background: AVATAR_COLORS[i % AVATAR_COLORS.length],
              color: "#fff", fontFamily: T.font, fontSize: 13, fontWeight: 600,
              display: "flex", alignItems: "center", justifyContent: "center",
              flexShrink: 0,
              }}>{(m.guest_name || "?").slice(0, 1)}</div>
            <div className="public-guestbook-card__meta" style={{ minWidth: 0 }}>
              <div className="public-guestbook-card__name" style={{
                fontFamily: T.font, fontSize: 13, fontWeight: 600,
                color: isPanel ? "#F5F1E8" : T.ink900,
              }}>
                {m.guest_name} 님
              </div>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 3 }}>
                {m.relationship && (
                  <span style={{
                    fontSize: 11, fontWeight: 600, color: T.gold700,
                    background: isPanel ? "rgba(199,166,91,0.22)" : T.gold100,
                    borderRadius: 2, padding: "2px 7px", fontFamily: T.font,
                  }}>{m.relationship}</span>
                )}
                <span style={{
                  fontSize: 11,
                  color: isPanel ? "rgba(245,241,232,0.5)" : T.ink400,
                  fontFamily: T.font,
                }}>
                  {m.created_at}
                </span>
              </div>
            </div>
          </div>
          <p className="public-guestbook-card__message" style={{
            fontFamily: T.font, fontSize: 13, lineHeight: 1.65,
            color: isPanel ? "rgba(245,241,232,0.82)" : T.ink600,
            margin: 0, whiteSpace: "pre-wrap",
            letterSpacing: "-0.011em",
            display: "-webkit-box",
            WebkitLineClamp: isPanel ? 4 : undefined,
            WebkitBoxOrient: isPanel ? "vertical" : undefined,
            overflow: isPanel ? "hidden" : undefined,
          }}>{m.message}</p>
        </article>
      ))}
    </div>
  );

  if (isPanel) {
    return (
      <div
        className="public-guestbook public-guestbook--panel"
        data-hero-interactive
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          height: "100%",
          touchAction: "manipulation",
          userSelect: "text",
        }}
      >
        {success && (
          <div style={{
            padding: "10px 14px", marginBottom: 8, flexShrink: 0,
            background: "rgba(80,200,120,0.18)", border: "1px solid rgba(80,200,120,0.35)",
            borderRadius: T.rSm, color: "#D1FAE5", fontSize: 13, textAlign: "center",
            fontFamily: T.font,
          }}>
            추모 메시지가 등록되었습니다.
          </div>
        )}
        {!forceShowForm && (
          <div style={{ display: "flex", gap: 8, marginBottom: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => { setShowForm(true); setError(""); }}
              style={{
                flex: 1, padding: "10px 12px",
                background: showForm ? T.gold600 : "rgba(255,255,255,0.1)",
                color: showForm ? "#1A1613" : "#fff",
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: 2, fontSize: 13, fontWeight: 700, cursor: "pointer",
                fontFamily: T.font,
              }}
            >
              메시지 쓰기
            </button>
            <button
              type="button"
              onClick={() => { setShowForm(false); setError(""); }}
              style={{
                flex: 1, padding: "10px 12px",
                background: !showForm ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.08)",
                color: "#fff", border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: 2, fontSize: 13, fontWeight: 700, cursor: "pointer",
                fontFamily: T.font,
              }}
            >
              남긴 글 보기
            </button>
          </div>
        )}
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {showForm ? formBlock : (
            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
              {listBlock}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="public-guestbook" style={{ padding: "80px 32px", background: T.paper }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        {/* 섹션 헤더 */}
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{
            fontSize: 11, fontWeight: 600, letterSpacing: "0.18em",
            textTransform: "uppercase", color: T.gold700,
            fontFamily: T.font, marginBottom: 10,
          }}>추모록</div>
          <h2 style={{
            fontSize: 28, fontWeight: 700, color: T.ink900,
            margin: "0 0 16px", letterSpacing: "-0.018em", fontFamily: T.font,
            wordBreak: "keep-all",
          }}>따뜻한 마음이 모인 곳</h2>
          <button
            type="button"
            onClick={() => { setShowForm(p => !p); setError(""); }}
            style={{
              padding: "12px 22px",
              background: showForm ? "transparent" : T.gold600,
              color: showForm ? T.navy700 : "#fff",
              border: showForm ? `1.5px solid ${T.navy100}` : "none",
              borderRadius: 2,
              fontSize: 14, fontWeight: 700, cursor: "pointer",
              fontFamily: T.font, letterSpacing: "-0.008em",
              display: "inline-flex", alignItems: "center", gap: 6,
              boxShadow: showForm ? "none" : "0 6px 16px rgba(199,166,91,0.28)",
              transition: "all 0.18s",
              minHeight: 44,
            }}
          >
            <PencilLine size={16} weight="light" />
            {showForm ? "닫기" : "메시지 쓰기"}
          </button>
        </div>

        {success && (
          <div style={{
            padding: "12px 20px", marginBottom: 24,
            background: "rgba(80,200,120,0.10)", border: "1px solid rgba(80,200,120,0.35)",
            borderRadius: T.rSm, color: "#276749", fontSize: 14, textAlign: "center",
            fontFamily: T.font,
          }}>
            ✅ 추모 메시지가 등록되었습니다. 고인의 명복을 빕니다.
          </div>
        )}

        {formBlock}
        {listBlock}

        {!loading && messages.length > 6 && (
          <div style={{ textAlign: "center", marginTop: 32 }}>
            <button
              type="button"
              onClick={() => {
                setShowAll((v) => {
                  const next = !v;
                  if (v) {
                    /* 접을 때 섹션 상단으로 스크롤 */
                    requestAnimationFrame(() => {
                      document.getElementById("guestbook-section")?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    });
                  }
                  return next;
                });
              }}
              style={{
                padding: "11px 28px", background: "#fff",
                border: `1px solid ${T.navy100}`,
                borderRadius: T.rFull, fontFamily: T.font,
                fontSize: 14, color: T.navy700, cursor: "pointer",
              }}
            >
              {showAll
                ? "메시지 접기 ↑"
                : `메시지 전체 보기 (${messages.length}개) →`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════
   전체화면 히어로 — 상단 패널 (접기 제스처와 하단 충돌 방지)
   메시지 폼은 시트 하단에 '메시지 등록' 고정
══════════════════════════════════════════ */
function HeroMemorialPanel({
  openTab,
  onSelectTab,
  onClose,
  minimized,
  onMinimize,
  onExpand,
  roomId,
  tributeCounts,
  onTributeCountsChange,
  guestbookMessages,
  onGuestbookMessagesChange,
  accentColor,
  inkColor,
  showDeceasedVideo = false,
  showDeceasedAudio = false,
  deceasedVideoActive = false,
  deceasedAudioActive = false,
  onDeceasedVideo,
  onDeceasedAudio,
}) {
  const stop = (e) => {
    e.stopPropagation();
  };

  /* 최소화: 미표시 — 상단 바로가기에서 다시 염 */
  if (minimized) {
    return null;
  }

  const ctaBlock = openTab !== "message" ? (
      <div
        className="public-hero-action-panel__cta"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          padding: 10,
          borderRadius: 2,
          background: "rgba(8,10,16,0.82)",
          border: "1px solid rgba(255,255,255,0.2)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          boxShadow: "0 14px 36px rgba(0,0,0,0.45)",
          order: 1,
        }}
      >
        <button
          type="button"
          onClick={onMinimize}
          aria-label="패널 닫기"
          style={{
            alignSelf: "center",
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: "4px 12px",
            marginBottom: 2,
            border: "none",
            background: "transparent",
            color: "rgba(245,241,232,0.65)",
            fontFamily: T.font,
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <CaretUp size={14} weight="bold" />
          터치하여 닫기
        </button>
        <div
          role="group"
          aria-label="추모 바로가기"
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "stretch",
            justifyContent: "center",
            gap: 8,
            width: "100%",
          }}
        >
          <button
            type="button"
            aria-pressed={openTab === "message"}
            onClick={() => onSelectTab(openTab === "message" ? null : "message")}
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              minHeight: 56,
              padding: "10px 6px",
              borderRadius: 2,
              border: "none",
              background: "linear-gradient(135deg, #C7A65B 0%, #D4B56E 55%, #C7A65B 100%)",
              color: "#1A1613",
              cursor: "pointer",
              fontFamily: T.font,
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: "-0.02em",
              boxShadow: "0 8px 20px rgba(199,166,91,0.4)",
            }}
          >
            <PencilLine size={20} weight="bold" />
            메시지
          </button>
          <button
            type="button"
            aria-pressed={openTab === "tribute"}
            onClick={() => onSelectTab(openTab === "tribute" ? null : "tribute")}
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              minHeight: 56,
              padding: "10px 6px",
              borderRadius: 2,
              border: openTab === "tribute"
                ? "1.5px solid rgba(199,166,91,0.7)"
                : "1.5px solid rgba(255,255,255,0.28)",
              background: openTab === "tribute"
                ? "rgba(199,166,91,0.22)"
                : "rgba(255,255,255,0.08)",
              color: "#F5F1E8",
              cursor: "pointer",
              fontFamily: T.font,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            <Flame size={20} weight={openTab === "tribute" ? "fill" : "regular"} color={T.gold600} />
            헌화
          </button>
          {showDeceasedVideo && (
            <button
              type="button"
              aria-pressed={deceasedVideoActive}
              onClick={() => onDeceasedVideo?.()}
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                minHeight: 56,
                padding: "10px 6px",
                borderRadius: 2,
                border: deceasedVideoActive
                  ? "1.5px solid rgba(199,166,91,0.7)"
                  : "1.5px solid rgba(255,255,255,0.28)",
                background: deceasedVideoActive
                  ? "rgba(199,166,91,0.22)"
                  : "rgba(255,255,255,0.08)",
                color: "#F5F1E8",
                cursor: "pointer",
                fontFamily: T.font,
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              <VideoCamera size={20} weight={deceasedVideoActive ? "fill" : "regular"} color={T.gold600} />
              {deceasedVideoActive ? "영상 닫기" : "고인영상"}
            </button>
          )}
          {showDeceasedAudio && (
            <button
              type="button"
              aria-pressed={deceasedAudioActive}
              onClick={() => onDeceasedAudio?.()}
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                minHeight: 56,
                padding: "10px 6px",
                borderRadius: 2,
                border: deceasedAudioActive
                  ? "1.5px solid rgba(199,166,91,0.7)"
                  : "1.5px solid rgba(255,255,255,0.28)",
                background: deceasedAudioActive
                  ? "rgba(199,166,91,0.22)"
                  : "rgba(255,255,255,0.08)",
                color: "#F5F1E8",
                cursor: "pointer",
                fontFamily: T.font,
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              <MusicNotes size={20} weight={deceasedAudioActive ? "fill" : "regular"} color={T.gold600} />
              {deceasedAudioActive ? "음성 닫기" : "고인음성"}
            </button>
          )}
        </div>
      </div>
  ) : null;

  const sheetBlock = openTab ? (
        <div
          className="public-hero-action-panel__sheet"
          style={{
            display: "flex",
            flexDirection: "column",
            background: "linear-gradient(180deg, rgba(18,22,32,0.94), rgba(12,14,20,0.98))",
            border: "1px solid rgba(255,255,255,0.18)",
            borderRadius: 2,
            boxShadow: "0 18px 48px rgba(0,0,0,0.42)",
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
            padding: "12px 14px 12px",
            height: openTab === "message"
              ? "min(calc(100dvh - 120px), 560px)"
              : "min(42vh, 360px)",
            maxHeight: openTab === "message"
              ? "min(calc(100dvh - 120px), 560px)"
              : "min(42vh, 360px)",
            overflow: "hidden",
            marginTop: 8,
            touchAction: "manipulation",
            userSelect: "text",
            order: 2,
          }}
        >
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            marginBottom: 8, gap: 8, flexShrink: 0,
          }}>
            <div>
              <div style={{
                fontSize: 11, fontWeight: 700, letterSpacing: "0.14em",
                textTransform: "uppercase", color: "rgba(245,241,232,0.55)",
              }}>
                {openTab === "tribute" ? "헌화" : "추모 메시지"}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#F5F1E8", marginTop: 2 }}>
                {openTab === "tribute" ? "촛불 · 향 · 꽃을 올립니다" : "작성 후 아래 ‘메시지 등록’을 누르세요"}
              </div>
            </div>
            <button
              type="button"
              aria-label="입력 닫기"
              onClick={onClose}
              style={{
                width: 40, height: 40, borderRadius: 2,
                border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(255,255,255,0.08)",
                color: "#F5F1E8", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <X size={18} weight="bold" />
            </button>
          </div>

          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {openTab === "tribute" && (
              <div style={{
                background: "rgba(255,255,255,0.06)",
                borderRadius: 2,
                padding: "8px 8px 0",
                border: "1px solid rgba(255,255,255,0.1)",
                overflowY: "auto",
              }}>
                <MemorialTributeActions
                  roomId={roomId}
                  counts={tributeCounts}
                  onCountsChange={onTributeCountsChange}
                  accentColor={accentColor || T.gold600}
                  inkColor={inkColor || "rgba(245,241,232,0.82)"}
                />
              </div>
            )}

            {openTab === "message" && (
              <GuestbookSection
                roomId={roomId}
                messages={guestbookMessages}
                onMessagesChange={onGuestbookMessagesChange}
                variant="panel"
                forceShowForm
              />
            )}
          </div>
        </div>
  ) : null;

  return (
    <div
      className={`public-hero-action-panel is-top${openTab ? " is-open" : ""}${openTab === "message" ? " is-message" : ""}`}
      role="dialog"
      aria-label="추모 기능"
      data-hero-interactive
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
      onClick={stop}
      style={{
        position: "absolute",
        left: 12,
        right: 12,
        top: "max(10px, env(safe-area-inset-top))",
        bottom: "auto",
        zIndex: 20,
        display: "flex",
        flexDirection: "column",
        gap: 0,
        maxWidth: 560,
        width: "calc(100% - 24px)",
        margin: "0 auto",
        pointerEvents: "auto",
        cursor: "default",
        userSelect: "text",
        touchAction: "manipulation",
      }}
    >
      {ctaBlock}
      {sheetBlock}
    </div>
  );
}

/* ══════════════════════════════════════════
   입장 게이트 — 비즈니스 로직 100% 유지, 스타일만 토큰 적용
══════════════════════════════════════════ */
function AccessGate({ room, onPass }) {
  const [inputName,  setInputName]  = useState("");
  const [inputBirth, setInputBirth] = useState("");
  const [error,      setError]      = useState("");
  const [shake,      setShake]      = useState(false);

  const currentUser = getCurrentUser();
  useEffect(() => { if (currentUser) onPass(); }, [currentUser, onPass]);

  const hasDeceasedInfo = room.deceased_name || room.deceased_birth_date;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    const nameInput = inputName.trim().replace(/\s+/g, "");
    let birthRaw = inputBirth.trim().replace(/[-.\s]/g, "");
    if (birthRaw.length === 6) {
      const yy = parseInt(birthRaw.slice(0, 2), 10);
      birthRaw = (yy >= 25 ? "19" : "20") + birthRaw;
    }
    const birthInput = birthRaw;
    const roomNameRaw = (room.deceased_name || room.title || "")
      .replace(/^고\s*|^故\s*/i, "").replace(/\s*추모관.*$/i, "")
      .trim().replace(/\s+/g, "");

    const nameOk  = nameInput === roomNameRaw ||
                    nameInput === (room.deceased_name || "").replace(/\s+/g, "");
    const dbBirth = (room.deceased_birth_date || "").replace(/[-.\s]/g, "");
    const birthOk = !room.deceased_birth_date || birthInput === dbBirth;

    if (!nameInput)  { setError("고인의 성함을 입력해 주세요."); triggerShake(); return; }
    if (!nameOk)     { setError("성함이 일치하지 않습니다. 다시 확인해 주세요."); triggerShake(); return; }
    if (room.deceased_birth_date && !birthInput) {
      setError("생년월일을 입력해 주세요."); triggerShake(); return;
    }
    if (!birthOk) { setError("생년월일이 일치하지 않습니다."); triggerShake(); return; }
    onPass();
  };

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  return (
    <main style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: `linear-gradient(165deg, var(--eruso-navy-900) 0%, var(--eruso-navy-700) 100%)`,
      fontFamily: T.font,
    }}>
      <style>{`
        @keyframes eruso-shake {
          0%,100% { transform: translateX(0); }
          20%      { transform: translateX(-8px); }
          40%      { transform: translateX(8px); }
          60%      { transform: translateX(-6px); }
          80%      { transform: translateX(6px); }
        }
      `}</style>
      <div style={{
        background: T.cream, borderRadius: T.rLg,
        padding: "48px 40px", maxWidth: 420, width: "100%",
        boxShadow: "0 24px 64px rgba(0,0,0,0.3)", textAlign: "center",
        animation: shake ? "eruso-shake 0.4s ease" : "none",
      }}>
        <div style={{ fontSize: 48, marginBottom: 14 }}>🕊️</div>
        <h1 style={{
          fontFamily: T.font, fontSize: "clamp(1.2rem,3.5vw,1.6rem)",
          color: T.navy900, marginBottom: 8, fontWeight: 700,
          letterSpacing: "-0.016em",
        }}>{room.title}</h1>
        <p style={{ color: T.ink500, fontSize: 14, marginBottom: 32, lineHeight: 1.65 }}>
          추모관에 입장하시려면 고인의 정보를 확인해 주세요.
        </p>
        <form onSubmit={handleSubmit} style={{ textAlign: "left" }}>
          <label style={{ display: "block", marginBottom: 14 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: T.ink600, display: "block", marginBottom: 6 }}>
              고인의 성함 <span style={{ color: T.gold600 }}>*</span>
            </span>
            <input type="text" value={inputName} onChange={e => setInputName(e.target.value)}
              placeholder="예: 김영희"
              style={{
                width: "100%", padding: "12px 14px", borderRadius: T.rSm,
                border: `1px solid ${T.ink200}`, fontSize: 14,
                background: "#fff", boxSizing: "border-box",
                fontFamily: T.font, letterSpacing: "-0.011em", outline: "none",
              }}
              onFocus={e => e.currentTarget.style.borderColor = "var(--eruso-navy-500)"}
              onBlur={e => e.currentTarget.style.borderColor = T.ink200}
            />
          </label>
          {(room.deceased_birth_date || hasDeceasedInfo) && (
            <label style={{ display: "block", marginBottom: 14 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: T.ink600, display: "block", marginBottom: 6 }}>
                생년월일
                {room.deceased_birth_date
                  ? <span style={{ color: T.gold600 }}> *</span>
                  : <span style={{ color: T.ink400, fontWeight: 400 }}> (선택)</span>
                }
              </span>
              <input type="text" value={inputBirth} onChange={e => setInputBirth(e.target.value)}
                placeholder="예: 500315 또는 19500315"
                style={{
                  width: "100%", padding: "12px 14px", borderRadius: T.rSm,
                  border: `1px solid ${T.ink200}`, fontSize: 14,
                  background: "#fff", boxSizing: "border-box",
                  fontFamily: T.font, letterSpacing: "-0.011em", outline: "none",
                }}
                onFocus={e => e.currentTarget.style.borderColor = "var(--eruso-navy-500)"}
                onBlur={e => e.currentTarget.style.borderColor = T.ink200}
              />
            </label>
          )}
          {error && (
            <p style={{
              color: T.danger, fontSize: 13, marginBottom: 14,
              padding: "8px 14px", background: "rgba(194,84,80,0.06)",
              borderRadius: T.rSm, fontFamily: T.font,
            }}>⚠️ {error}</p>
          )}
          <button type="submit" style={{
            width: "100%", padding: "13px",
            background: T.navy700, color: "#fff",
            border: "none", borderRadius: T.rSm,
            fontSize: 14, fontWeight: 600, cursor: "pointer",
            fontFamily: T.font, letterSpacing: "-0.008em",
            transition: "background 0.18s",
          }}
            onMouseEnter={e => e.currentTarget.style.background = T.navy900}
            onMouseLeave={e => e.currentTarget.style.background = T.navy700}
          >추모관 입장</button>
        </form>
        <p style={{ marginTop: 18, fontSize: 12, color: T.ink400, lineHeight: 1.6, fontFamily: T.font }}>
          입력하신 정보는 저장되지 않으며, 입장 확인 용도로만 사용됩니다.
        </p>
      </div>
    </main>
  );
}

/* ══════════════════════════════════════════
   메인 컴포넌트
══════════════════════════════════════════ */
function MemorialPublicView() {
  const { id }     = useParams();
  const location   = useLocation();
  const navigate   = useNavigate();

  /* ── 비즈니스 로직 ──
   * 게스트 검색(guestVerified)은 공개 추모관만 바로 입장.
   * 비공개는 로그인 회원·관리자·가족 도구만 허용 (게스트 우회 금지).
   */
  const loggedInUser = getCurrentUser({ context: "user" }) !== null;
  const loggedInAdmin = isFromAdminConsole() && !!getCurrentUser({ context: "admin" });
  const [room,           setRoom]          = useState(null);
  const [loading,        setLoading]       = useState(true);
  const [errorMessage,   setErrorMessage]  = useState("");
  const [admitted,       setAdmitted]      = useState(loggedInUser || loggedInAdmin);
  const familyUser = getCurrentUser({ context: "user" }) || getCurrentUser();
  const isFamilyViewer =
    isFamilyMemberAccount(familyUser) || location.state?.familyTools === true;
  const [showGuestbook,  setShowGuestbook] = useState(false);
  const [guestbookMessages, setGuestbookMessages] = useState([]);
  const [funeralNotice,  setFuneralNotice] = useState(null);
  const [bgVideoLoaded,  setBgVideoLoaded] = useState(false);
  const [bgmPlaying,     setBgmPlaying]    = useState(false);
  const [bgmMuted,       setBgmMuted]      = useState(false);
  const [bgmAwaitingTap, setBgmAwaitingTap] = useState(false);
  const [heroExpanded, setHeroExpanded] = useState(
    () => typeof window !== "undefined"
      && new URLSearchParams(window.location.search).get("from") === "wall"
  );
  const [heroPanelTab, setHeroPanelTab] = useState(null); // null | 'tribute' | 'message'
  const [heroPanelMinimized, setHeroPanelMinimized] = useState(true); // 전체화면: 패널 기본 숨김(최소화)
  const [heroDragging, setHeroDragging] = useState(false);
  const [heroGeom, setHeroGeom] = useState(null); /* { top, height } during drag */
  const [heroNoTransition, setHeroNoTransition] = useState(false); /* geom 정착 handoff */
  /** 펼침/접기 DOM 보간 중 — CSS 변수로 top/height (React 매프레임 setState·마스크 번쩍 방지) */
  const [heroCssAnim, setHeroCssAnim] = useState(false);
  /** 접기 handoff 직후 1~2프레임 스크롤 잠금 유지 — unlock 번쩍임 방지 */
  const [heroHandoffLock, setHeroHandoffLock] = useState(false);
  /* 초상화: 템플릿 프레임 안(작음) ↔ 클릭 시 템플릿 덮기 · Step5 독립 드래그 */
  const [portraitCovering, setPortraitCovering] = useState(false);
  const [portraitPos, setPortraitPos] = useState(null); /* { left, top } % · 중심 기준 */
  const [portraitSize, setPortraitSize] = useState(null); /* { width } px · nested만 */
  const [portraitDragging, setPortraitDragging] = useState(false);
  const [portraitResizing, setPortraitResizing] = useState(false);
  const portraitDragRef = useRef({
    active: false,
    moved: false,
    suppressClick: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originLeft: 50,
    originTop: 52,
    heroW: 1,
    heroH: 1,
  });
  const portraitResizeRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originWidth: 0,
    heroW: 1,
    heroH: 1,
    edge: "se",
  });
  const portraitPointersRef = useRef(new Map());
  const portraitPinchRef = useRef({
    active: false,
    startDist: 0,
    originWidth: 0,
    heroW: 1,
    heroH: 1,
  });
  // framePortraitStyle / JS 슬롯 추격 제거 — CSS plane 이 전체화면에도 고정
  /* 고인 영상 — Step1~4: 표시·이동·크기·전체화면(CSS, 브라우저 FS API 미사용) */
  const [heroDeceasedActive, setHeroDeceasedActive] = useState(false);
  const [deceasedMediaItems, setDeceasedMediaItems] = useState([]);
  const [deceasedPanelPos, setDeceasedPanelPos] = useState(null); /* { left, top } 히어로 % */
  const [deceasedPanelSize, setDeceasedPanelSize] = useState(null); /* { width } px */
  const [deceasedPanelDragging, setDeceasedPanelDragging] = useState(false);
  const [deceasedPanelResizing, setDeceasedPanelResizing] = useState(false);
  const [deceasedPanelFullscreen, setDeceasedPanelFullscreen] = useState(false);
  const [deceasedVolume, setDeceasedVolume] = useState(80); /* 0–100 */
  const [deceasedMuted, setDeceasedMuted] = useState(false);
  const heroDeceasedVideoRef = useRef(null);
  const deceasedPlayerRef = useRef(null);
  const deceasedWasBgmPlaying = useRef(false);
  const deceasedPanelPreFsRef = useRef(null); /* { pos, size } */
  const deceasedPanelFullscreenRef = useRef(false);
  const deceasedPanelDragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originLeft: 0,
    originTop: 0,
    heroW: 1,
    heroH: 1,
  });
  const deceasedPanelResizeRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originWidth: 0,
    originLeft: 0,
    originTop: 0,
    heroW: 1,
    heroH: 1,
    edge: "se",
  });
  /* body 포털 인히어로 배치(viewport px) — FS 전환 시에도 동일 트리 유지 */
  const [deceasedInHeroBox, setDeceasedInHeroBox] = useState({ left: 0, top: 0, width: 320 });
  const [deceasedPanelOpacity, setDeceasedPanelOpacity] = useState(0);
  const deceasedFadeTimerRef = useRef(null);
  const DECEASED_FADE_MS = 200;
  /* 고인 음성 — 영상과 독립 패널 (동시 재생) */
  const [heroDeceasedAudioActive, setHeroDeceasedAudioActive] = useState(false);
  const [deceasedAudioPanelPos, setDeceasedAudioPanelPos] = useState(null);
  const [deceasedAudioDragging, setDeceasedAudioDragging] = useState(false);
  const [deceasedAudioVolume, setDeceasedAudioVolume] = useState(80);
  const [deceasedAudioMuted, setDeceasedAudioMuted] = useState(false);
  const [deceasedAudioInHeroBox, setDeceasedAudioInHeroBox] = useState({ left: 0, top: 0, width: 320 });
  const [deceasedAudioPanelOpacity, setDeceasedAudioPanelOpacity] = useState(0);
  const heroDeceasedAudioRef = useRef(null);
  const deceasedAudioPlayerRef = useRef(null);
  const deceasedAudioFadeTimerRef = useRef(null);
  const deceasedAudioDragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originLeft: 0,
    originTop: 0,
    heroW: 1,
    heroH: 1,
    panelW: 280,
  });
  const [tributeCounts, setTributeCounts] = useState({ candle: 0, incense: 0, flower: 0 });
  const [goingHome,      setGoingHome]     = useState(false);
  const [homeCountdown,  setHomeCountdown] = useState(3);
  const fromAdminConsole = isFromAdminConsole() || location.search.includes("from=admin");
  const fromWallView = isFromWallView() || location.search.includes("from=wall");
  const appHomePath = getAppHomePath();
  const handleNavBack = useCallback(() => {
    // 관리자 새 창 미리보기 / 분할보기 크게보기는 명시 경로로 복귀
    if (fromAdminConsole || fromWallView) {
      navigate(appHomePath, { replace: true });
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(appHomePath, { replace: true });
  }, [appHomePath, fromAdminConsole, fromWallView, navigate]);
  const heroRef          = useRef(null);
  const heroSlotRef      = useRef(null);
  const heroAnimTimerRef = useRef(null);
  const heroDragRafRef = useRef(0);
  const heroTweenRafRef = useRef(0);
  const heroPendingGeomRef = useRef(null);
  const heroGeomRef = useRef(null);
  /** 펼침 정착 크기 — 클릭 시 innerHeight가 커져도 접기 from이 따라 커지지 않게 고정 */
  const heroFsGeomRef = useRef({ top: 0, height: typeof window !== "undefined" ? window.innerHeight : 800 });
  const heroScrollLockRef = useRef(null);
  const heroAnimMsRef = useRef(HERO_ANIM_MS_DEFAULT);
  const [heroAnimMs, setHeroAnimMs] = useState(HERO_ANIM_MS_DEFAULT);
  const heroPointerRef   = useRef({
    active: false,
    pointerId: null,
    startY: 0,
    moved: false,
    startExpanded: false,
    originTop: 0,
    originH: 0,
    lastY: 0,
    lastT: 0,
    samples: [], /* { y, t } */
    progress: 0,
    travel: 1,
    slotTop: 0,
    targetH: 0,
  });
  const prefersReduced   = typeof window !== "undefined"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bgmRef       = useRef(null);
  const bgmAcRef     = useRef(null);
  const bgmSourceRef = useRef(null);
  const bgmGainRef   = useRef(null);
  const bgmBufferRef = useRef(null);
  const bgmStartedAt = useRef(0);
  const bgmOffset    = useRef(0);
  const bgmPlayGenRef = useRef(0);   // 겹치는 play 호출 무효화
  const bgmPlayingRef = useRef(false);
  const bgmContinueRef = useRef(false);
  const bgmAutostartDoneRef = useRef(false);

  const fetchPublicRoom = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const res = await API.get(`/memorial-rooms/${id}`);
      const data = res.data;
      setRoom(data);
      setTributeCounts(tributeCountsFromRoom(data));

      const isPublic = data?.is_public === true || data?.isPublic === true;
      const canBypassPrivate =
        getCurrentUser({ context: "user" }) !== null
        || (isFromAdminConsole() && !!getCurrentUser({ context: "admin" }))
        || isFamilyMemberAccount(getCurrentUser({ context: "user" }) || getCurrentUser())
        || location.state?.familyTools === true;

      if (isPublic) {
        setAdmitted(true);
      } else if (canBypassPrivate) {
        setAdmitted(true);
      } else {
        // 비공개 + 게스트/비로그인: 입장 차단 (AccessGate로도 열지 않음)
        setAdmitted(false);
        setErrorMessage("private");
        setRoom(null);
      }
    } catch (err) {
      console.error("공개 추모관 조회 오류:", err);
      setErrorMessage("공개 추모관 정보를 불러오지 못했습니다.");
    } finally { setLoading(false); }
  }, [id, location.state?.familyTools]);

  useEffect(() => { fetchPublicRoom(); }, [fetchPublicRoom]);

  /* 고인 영상 — room 페이로드 + 공개 전용 API (누락 대비) */
  useEffect(() => {
    if (!id || !admitted) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get(`/memorial-rooms/${id}/deceased-media/public`);
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        if (!cancelled) setDeceasedMediaItems(items);
      } catch {
        if (!cancelled) setDeceasedMediaItems([]);
      }
    })();
    return () => { cancelled = true; };
  }, [id, admitted]);

  // 통계·목록이 같은 방명록 배열을 쓰도록 부모에서 선조회
  const handleGuestbookMessagesChange = useCallback((msgs) => {
    setGuestbookMessages(Array.isArray(msgs) ? msgs : []);
  }, []);

  useEffect(() => {
    if (!id || !admitted) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get(`/memorial-rooms/${id}/guestbook`);
        const list = normalizeGuestbookList(res.data);
        if (!cancelled) setGuestbookMessages(list);
      } catch {
        /* GuestbookSection 재조회로 보완 */
      }
    })();
    return () => { cancelled = true; };
  }, [id, admitted]);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await getFuneralNoticePublic(id);
        if (!cancelled) setFuneralNotice(res.data || null);
      } catch {
        if (!cancelled) setFuneralNotice(null);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  // 홈 버튼: 안내 팝업 후 3초 뒤 홈(관리 홈 / 사용자 홈 / 게스트 찾기)으로 이동
  useEffect(() => {
    if (!goingHome) return undefined;
    setHomeCountdown(3);
    const tick = window.setInterval(() => {
      setHomeCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    const timer = window.setTimeout(() => {
      window.location.replace(getAppHomePath());
    }, 3000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(timer);
    };
  }, [goingHome]);

  // BGM 플레이리스트 (유료 · 최대 10곡) — sequential | random | selected
  const bgmTracks = useMemo(() => {
    const list = Array.isArray(room?.bgm_tracks) ? room.bgm_tracks.filter((x) => x?.file_url) : [];
    if (list.length) return list;
    if (room?.bgm_url) return [{ id: 0, file_url: room.bgm_url, title: room.bgm_title || "배경음악" }];
    return [];
  }, [room?.bgm_tracks, room?.bgm_url, room?.bgm_title]);
  const bgmMode = (room?.bgm_playback_mode || "sequential").toLowerCase();
  const [bgmTrackIdx, setBgmTrackIdx] = useState(0);
  const activeBgmTrack = useMemo(() => {
    if (!bgmTracks.length) return null;
    if (bgmMode === "selected" && room?.bgm_selected_track_id) {
      const hit = bgmTracks.find((tr) => Number(tr.id) === Number(room.bgm_selected_track_id));
      if (hit) return hit;
    }
    const safe = ((bgmTrackIdx % bgmTracks.length) + bgmTracks.length) % bgmTracks.length;
    return bgmTracks[safe];
  }, [bgmTracks, bgmMode, room?.bgm_selected_track_id, bgmTrackIdx]);
  const bgmUrl = activeBgmTrack ? getBackendAssetUrl(activeBgmTrack.file_url) : null;
  const bgmShouldLoop = bgmMode === "selected" || bgmTracks.length <= 1;
  const bgmVolume = (room?.bgm_volume ?? 40) / 100;

  const deceasedMediaList = useMemo(() => {
    const fromRoom = Array.isArray(room?.deceased_media) ? room.deceased_media : [];
    const merged = [...fromRoom, ...deceasedMediaItems];
    const byId = new Map();
    merged.forEach((x) => {
      if (!x?.file_url) return;
      if (x.status && x.status !== "approved") return;
      byId.set(Number(x.id), x);
    });
    return Array.from(byId.values());
  }, [room?.deceased_media, deceasedMediaItems]);

  const approvedDeceasedVideo = useMemo(
    () => deceasedMediaList.find((x) => String(x.media_type || "").toLowerCase() === "video") || null,
    [deceasedMediaList],
  );
  const approvedDeceasedAudio = useMemo(
    () => deceasedMediaList.find((x) => String(x.media_type || "").toLowerCase() === "audio") || null,
    [deceasedMediaList],
  );
  /* 하위 호환 별칭 — 영상 패널은 video만 사용 */
  const primaryDeceasedVideo = approvedDeceasedVideo;

  const advanceBgmTrack = useCallback(() => {
    if (bgmTracks.length <= 1 || bgmMode === "selected") return;
    if (bgmMode === "random") {
      setBgmTrackIdx((prev) => {
        if (bgmTracks.length < 2) return prev;
        let next = Math.floor(Math.random() * bgmTracks.length);
        if (next === prev) next = (next + 1) % bgmTracks.length;
        return next;
      });
    } else {
      setBgmTrackIdx((prev) => (prev + 1) % bgmTracks.length);
    }
  }, [bgmTracks.length, bgmMode]);

  /** Web Audio + HTML audio 모두 중지 — 동시 재생 방지 */
  const stopAllBgmSources = useCallback(() => {
    if (bgmSourceRef.current) {
      try { bgmSourceRef.current.onended = null; } catch {}
      try { bgmSourceRef.current.stop(); } catch {}
      try { bgmSourceRef.current.disconnect(); } catch {}
      bgmSourceRef.current = null;
    }
    if (bgmRef.current) {
      try {
        bgmRef.current.onended = null;
        bgmRef.current.pause();
        bgmRef.current.currentTime = 0;
      } catch {}
    }
  }, []);

  // 입장 전 미리 로드해 두어, 자동재생·첫 터치 때 바로 나오게
  useEffect(() => {
    if (!bgmUrl) return undefined;
    let cancelled = false;
    bgmBufferRef.current = null;
    (async () => {
      try {
        if (!bgmAcRef.current) bgmAcRef.current = new (window.AudioContext || window.webkitAudioContext)();
        const res = await fetch(bgmUrl);
        const arrayBuf = await res.arrayBuffer();
        if (cancelled) return;
        bgmBufferRef.current = await bgmAcRef.current.decodeAudioData(arrayBuf);
      } catch (e) {
        console.warn("BGM prefetch failed", e);
      }
    })();
    return () => { cancelled = true; };
  }, [bgmUrl]);

  const initBgm = async () => {
    if (!bgmUrl) return false;
    try {
      if (!bgmAcRef.current) bgmAcRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const ac = bgmAcRef.current;
      if (ac.state === "suspended") await ac.resume();
      if (!bgmBufferRef.current) {
        const res = await fetch(bgmUrl);
        const arrayBuf = await res.arrayBuffer();
        bgmBufferRef.current = await ac.decodeAudioData(arrayBuf);
      }
      if (!bgmGainRef.current) {
        bgmGainRef.current = ac.createGain();
        bgmGainRef.current.connect(ac.destination);
      }
      bgmGainRef.current.gain.value = bgmMuted ? 0 : bgmVolume;
      return true;
    } catch (e) { console.warn("BGM init failed", e); return false; }
  };

  const playBgmBuffer = async (offset = 0) => {
    const gen = ++bgmPlayGenRef.current;
    // 항상 기존 소스 전부 중지 후 하나만 재생
    stopAllBgmSources();

    const markPlaying = () => {
      if (gen !== bgmPlayGenRef.current) return;
      bgmPlayingRef.current = true;
      setBgmPlaying(true);
      setBgmAwaitingTap(false);
    };

    const ok = await initBgm();
    if (gen !== bgmPlayGenRef.current) return false;

    if (!ok) {
      if (bgmRef.current) {
        try {
          bgmRef.current.volume = bgmMuted ? 0 : bgmVolume;
          bgmRef.current.loop = bgmShouldLoop;
          bgmRef.current.onended = () => {
            if (gen !== bgmPlayGenRef.current) return;
            if (!bgmShouldLoop) {
              bgmContinueRef.current = true;
              bgmPlayingRef.current = false;
              setBgmPlaying(false);
              advanceBgmTrack();
            }
          };
          await bgmRef.current.play();
          markPlaying();
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }

    try {
      const ac = bgmAcRef.current;
      if (ac.state === "suspended") await ac.resume();
      if (gen !== bgmPlayGenRef.current) return false;

      // HTML audio는 Web Audio 경로에서 절대 재생하지 않음
      if (bgmRef.current) {
        try { bgmRef.current.pause(); bgmRef.current.currentTime = 0; } catch {}
      }

      const src = ac.createBufferSource();
      src.buffer = bgmBufferRef.current;
      src.loop = bgmShouldLoop;
      src.loopStart = 0;
      src.loopEnd = bgmBufferRef.current.duration;
      src.connect(bgmGainRef.current);
      if (!bgmShouldLoop) {
        src.onended = () => {
          if (gen !== bgmPlayGenRef.current) return;
          if (bgmSourceRef.current !== src) return;
          bgmSourceRef.current = null;
          bgmBufferRef.current = null;
          bgmOffset.current = 0;
          bgmContinueRef.current = true;
          bgmPlayingRef.current = false;
          setBgmPlaying(false);
          advanceBgmTrack();
        };
      }
      src.start(0, offset % bgmBufferRef.current.duration);
      bgmSourceRef.current = src;
      bgmStartedAt.current = ac.currentTime - offset;
      bgmOffset.current = 0;
      markPlaying();
      return true;
    } catch (e) {
      console.warn("BGM play failed", e);
      return false;
    }
  };

  const pauseBgm = () => {
    bgmPlayGenRef.current += 1; // 진행 중 play 무효화
    if (bgmSourceRef.current && bgmAcRef.current) {
      bgmOffset.current = Math.max(0, bgmAcRef.current.currentTime - bgmStartedAt.current);
      try { bgmSourceRef.current.onended = null; } catch {}
      try { bgmSourceRef.current.stop(); } catch {}
      try { bgmSourceRef.current.disconnect(); } catch {}
      bgmSourceRef.current = null;
    }
    if (bgmRef.current) {
      try { bgmRef.current.pause(); } catch {}
    }
    bgmPlayingRef.current = false;
    setBgmPlaying(false);
  };

  const toggleBgm  = () => { if (bgmPlaying) pauseBgm(); else playBgmBuffer(bgmOffset.current); };
  const toggleMute = () => {
    const next = !bgmMuted; setBgmMuted(next);
    if (bgmGainRef.current) bgmGainRef.current.gain.value = next ? 0 : bgmVolume;
    if (bgmRef.current) bgmRef.current.muted = next;
  };

  const pauseBgmForDeceasedMedia = () => {
    if (!deceasedWasBgmPlaying.current) {
      deceasedWasBgmPlaying.current = !!bgmPlayingRef.current;
    }
    if (bgmPlayingRef.current) pauseBgm();
  };

  const stopHeroDeceasedVideo = () => {
    if (deceasedFadeTimerRef.current) {
      clearTimeout(deceasedFadeTimerRef.current);
      deceasedFadeTimerRef.current = null;
    }
    setDeceasedPanelOpacity(0);
    const finish = () => {
      if (heroDeceasedVideoRef.current) {
        try {
          heroDeceasedVideoRef.current.pause();
          heroDeceasedVideoRef.current.currentTime = 0;
        } catch { /* ignore */ }
      }
      deceasedPanelDragRef.current.active = false;
      deceasedPanelResizeRef.current.active = false;
      deceasedPanelPreFsRef.current = null;
      deceasedPanelFullscreenRef.current = false;
      setDeceasedPanelDragging(false);
      setDeceasedPanelResizing(false);
      setDeceasedPanelFullscreen(false);
      setHeroDeceasedActive(false);
    };
    if (typeof window === "undefined" || prefersReduced) {
      finish();
      return;
    }
    deceasedFadeTimerRef.current = window.setTimeout(finish, DECEASED_FADE_MS);
  };

  const startHeroDeceasedVideo = () => {
    if (!approvedDeceasedVideo?.file_url) return;
    if (deceasedFadeTimerRef.current) {
      clearTimeout(deceasedFadeTimerRef.current);
      deceasedFadeTimerRef.current = null;
    }
    pauseBgmForDeceasedMedia();
    setPortraitCovering(false);
    // 접힌 히어로에서는 이동 공간이 좁음 → 펼친 뒤 바로 드래그 가능하게
    const needExpand = !heroExpanded;
    if (needExpand) {
      try { expandHero(); } catch { /* ignore */ }
    }

    const heroEl = heroRef.current;
    const hr = heroEl?.getBoundingClientRect();
    const heroW = hr?.width || (typeof window !== "undefined" ? window.innerWidth : 640);
    // 펼침 직후·애니메이션 중에도 뷰포트 기준으로 고정 → 크기/위치 깜빡임 방지
    const heroH = typeof window !== "undefined" ? window.innerHeight : 720;
    const leftBase = hr?.left ?? 0;
    const topBase = 0;
    const nextWidth = clampDeceasedPanelWidth(
      getDefaultDeceasedPanelWidth(heroW, heroH),
      heroW,
    );
    const centered = clampDeceasedPanelPos(
      getDefaultDeceasedPanelPos(heroW, nextWidth),
      nextWidth,
      heroW,
      heroH,
    );
    const box = {
      left: leftBase + (centered.left / 100) * heroW,
      top: topBase + (centered.top / 100) * heroH,
      width: nextWidth,
    };
    setDeceasedPanelSize({ width: nextWidth });
    setDeceasedPanelPos(centered);
    setDeceasedInHeroBox(box);
    setDeceasedPanelFullscreen(false);
    deceasedPanelFullscreenRef.current = false;
    setDeceasedPanelOpacity(0);
    setHeroDeceasedActive(true);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setDeceasedPanelOpacity(1));
      });
      window.setTimeout(() => setDeceasedPanelOpacity(1), DECEASED_FADE_MS + 80);
    } else {
      setDeceasedPanelOpacity(1);
    }
  };

  const toggleHeroDeceasedVideo = () => {
    if (heroDeceasedActive) stopHeroDeceasedVideo();
    else startHeroDeceasedVideo();
  };

  const stopHeroDeceasedAudio = () => {
    if (deceasedAudioFadeTimerRef.current) {
      clearTimeout(deceasedAudioFadeTimerRef.current);
      deceasedAudioFadeTimerRef.current = null;
    }
    setDeceasedAudioPanelOpacity(0);
    const finish = () => {
      if (heroDeceasedAudioRef.current) {
        try {
          heroDeceasedAudioRef.current.pause();
          heroDeceasedAudioRef.current.currentTime = 0;
        } catch { /* ignore */ }
      }
      deceasedAudioDragRef.current.active = false;
      setDeceasedAudioDragging(false);
      setHeroDeceasedAudioActive(false);
    };
    if (typeof window === "undefined" || prefersReduced) {
      finish();
      return;
    }
    deceasedAudioFadeTimerRef.current = window.setTimeout(finish, DECEASED_FADE_MS);
  };

  const startHeroDeceasedAudio = () => {
    if (!approvedDeceasedAudio?.file_url) return;
    if (deceasedAudioFadeTimerRef.current) {
      clearTimeout(deceasedAudioFadeTimerRef.current);
      deceasedAudioFadeTimerRef.current = null;
    }
    pauseBgmForDeceasedMedia();
    setPortraitCovering(false);
    const needExpand = !heroExpanded;
    if (needExpand) {
      try { expandHero(); } catch { /* ignore */ }
    }
    const heroEl = heroRef.current;
    const hr = heroEl?.getBoundingClientRect();
    const heroW = hr?.width || (typeof window !== "undefined" ? window.innerWidth : 640);
    const heroH = typeof window !== "undefined" ? window.innerHeight : 720;
    const leftBase = hr?.left ?? 0;
    const topBase = 0;
    const nextWidth = getDefaultAudioPanelWidth(heroW);
    const pos = clampDeceasedPanelPos(
      getDefaultAudioPanelPos(heroW, nextWidth),
      nextWidth,
      heroW,
      heroH,
    );
    setDeceasedAudioPanelPos(pos);
    setDeceasedAudioInHeroBox({
      left: leftBase + (pos.left / 100) * heroW,
      top: topBase + (pos.top / 100) * heroH,
      width: nextWidth,
    });
    setDeceasedAudioPanelOpacity(0);
    setHeroDeceasedAudioActive(true);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setDeceasedAudioPanelOpacity(1));
      });
      window.setTimeout(() => setDeceasedAudioPanelOpacity(1), DECEASED_FADE_MS + 80);
    } else {
      setDeceasedAudioPanelOpacity(1);
    }
  };

  const toggleHeroDeceasedAudio = () => {
    if (heroDeceasedAudioActive) stopHeroDeceasedAudio();
    else startHeroDeceasedAudio();
  };

  /* Step5: 영정 — 드래그=이동 · 가장자리/핀치=확대축소 · 탭=크게보기 */
  const onPortraitPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    if (e.target?.closest?.("[data-portrait-resize]")) return;
    e.stopPropagation(); /* 히어로 펼침 제스처와 분리 */
    if (portraitResizeRef.current.active) return;
    try { e.preventDefault(); } catch { /* ignore */ }

    /* 크게 보기 중: 탭으로만 복귀 (Android WebView는 click 미발생) */
    if (portraitCovering) {
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;
      const onMoveCover = (ev) => {
        if (pointerId != null && ev.pointerId !== pointerId) return;
        if (Math.abs(ev.clientX - startX) > 16 || Math.abs(ev.clientY - startY) > 16) {
          moved = true;
        }
      };
      const onUpCover = (ev) => {
        if (pointerId != null && ev.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", onMoveCover);
        window.removeEventListener("pointerup", onUpCover);
        window.removeEventListener("pointercancel", onUpCover);
        if (!moved) {
          portraitDragRef.current.suppressClick = true;
          setPortraitCovering(false);
        }
      };
      window.addEventListener("pointermove", onMoveCover, { passive: true });
      window.addEventListener("pointerup", onUpCover);
      window.addEventListener("pointercancel", onUpCover);
      return;
    }

    const hero = heroRef.current;
    const node = e.currentTarget;
    if (!hero || !node) return;
    const hr = hero.getBoundingClientRect();
    const pr = node.getBoundingClientRect();

    portraitPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      node.setPointerCapture(e.pointerId);
    } catch { /* ignore */ }

    const beginPinch = () => {
      const pts = [...portraitPointersRef.current.values()];
      if (pts.length < 2) return;
      const dist = portraitPointerDistance(pts[0], pts[1]);
      if (dist < 8) return;
      const originWidth = clampPortraitWidth(
        portraitSize?.width || pr.width,
        hr.width,
        hr.height,
      );
      if (portraitPos == null) {
        const left = ((pr.left + pr.width / 2) - hr.left) / Math.max(1, hr.width) * 100;
        const top = ((pr.top + pr.height / 2) - hr.top) / Math.max(1, hr.height) * 100;
        setPortraitPos({ left, top });
      }
      portraitDragRef.current.active = false;
      setPortraitDragging(false);
      portraitPinchRef.current = {
        active: true,
        startDist: dist,
        originWidth,
        heroW: Math.max(1, hr.width),
        heroH: Math.max(1, hr.height),
      };
      portraitDragRef.current.suppressClick = true;
      portraitDragRef.current.moved = true;
      setPortraitSize({ width: originWidth });
      setPortraitResizing(true);
    };

    /* 두 번째 손가락 → 핀치 줌 (기존 리스너가 move 처리) */
    if (portraitPointersRef.current.size >= 2) {
      beginPinch();
      return;
    }

    if (!portraitPinchRef.current.active) {
      const halfWPct = (pr.width / 2) / Math.max(1, hr.width) * 100;
      const halfHPct = (pr.height / 2) / Math.max(1, hr.height) * 100;
      let originLeft = portraitPos?.left;
      let originTop = portraitPos?.top;
      if (originLeft == null || originTop == null) {
        originLeft = ((pr.left + pr.width / 2) - hr.left) / Math.max(1, hr.width) * 100;
        originTop = ((pr.top + pr.height / 2) - hr.top) / Math.max(1, hr.height) * 100;
      }

      portraitDragRef.current = {
        active: true,
        moved: false,
        suppressClick: false,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originLeft,
        originTop,
        heroW: Math.max(1, hr.width),
        heroH: Math.max(1, hr.height),
        minLeft: halfWPct,
        maxLeft: Math.max(halfWPct, 100 - halfWPct),
        minTop: halfHPct,
        maxTop: Math.max(halfHPct, 100 - halfHPct),
      };
      setPortraitDragging(true);
    }

    const onMove = (ev) => {
      if (portraitPointersRef.current.has(ev.pointerId)) {
        portraitPointersRef.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      }
      if (ev.cancelable) {
        try { ev.preventDefault(); } catch { /* ignore */ }
      }

      if (portraitPinchRef.current.active || portraitPointersRef.current.size >= 2) {
        if (!portraitPinchRef.current.active) beginPinch();
        const pts = [...portraitPointersRef.current.values()];
        if (pts.length >= 2 && portraitPinchRef.current.startDist > 0) {
          const dist = portraitPointerDistance(pts[0], pts[1]);
          const scale = dist / portraitPinchRef.current.startDist;
          setPortraitSize({
            width: clampPortraitWidth(
              portraitPinchRef.current.originWidth * scale,
              portraitPinchRef.current.heroW,
              portraitPinchRef.current.heroH,
            ),
          });
        }
        return;
      }

      const st = portraitDragRef.current;
      if (!st.active || (st.pointerId != null && ev.pointerId !== st.pointerId)) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      if (!st.moved && (Math.abs(dx) > 16 || Math.abs(dy) > 16)) {
        st.moved = true;
        st.suppressClick = true;
      }
      if (!st.moved) return;
      const left = Math.min(
        st.maxLeft ?? 98,
        Math.max(st.minLeft ?? 2, st.originLeft + (dx / st.heroW) * 100),
      );
      const top = Math.min(
        st.maxTop ?? 98,
        Math.max(st.minTop ?? 2, st.originTop + (dy / st.heroH) * 100),
      );
      setPortraitPos({ left, top });
    };

    const finish = (ev) => {
      portraitPointersRef.current.delete(ev.pointerId);
      try { node.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }

      if (portraitPointersRef.current.size < 2 && portraitPinchRef.current.active) {
        portraitPinchRef.current.active = false;
        setPortraitResizing(false);
      }

      const st = portraitDragRef.current;
      if (st.active && (st.pointerId == null || ev.pointerId === st.pointerId)) {
        const wasTap = !st.moved && !portraitPinchRef.current.active;
        st.active = false;
        setPortraitDragging(false);
        if (wasTap && portraitPointersRef.current.size === 0) {
          st.suppressClick = true;
          setPortraitCovering(true);
        }
      }

      if (portraitPointersRef.current.size === 0) {
        node.removeEventListener("pointermove", onMove);
        node.removeEventListener("pointerup", finish);
        node.removeEventListener("pointercancel", finish);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        portraitPinchRef.current.active = false;
        setPortraitResizing(false);
      }
    };

    node.addEventListener("pointermove", onMove, { passive: false });
    node.addEventListener("pointerup", finish);
    node.addEventListener("pointercancel", finish);
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };

  const onPortraitClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      portraitDragRef.current.suppressClick
      || portraitDragRef.current.moved
      || portraitResizeRef.current.active
      || portraitResizing
      || portraitPinchRef.current.active
    ) {
      portraitDragRef.current.suppressClick = false;
      portraitDragRef.current.moved = false;
      return;
    }
    setPortraitCovering((v) => !v);
  };

  /* Step5b: 영정 작은 틀 크기 조절 (중심 고정, 3:4) */
  const onPortraitResizePointerDown = (e, edge = "se") => {
    if (e.button != null && e.button !== 0) return;
    if (portraitCovering) return;
    if (portraitDragRef.current.active) return;
    if (portraitPinchRef.current.active) return;
    e.preventDefault();
    e.stopPropagation();
    const hero = heroRef.current;
    const node = e.currentTarget?.closest?.("[data-hero-portrait]") || e.currentTarget?.parentElement;
    if (!hero || !node) return;
    const hr = hero.getBoundingClientRect();
    const pr = node.getBoundingClientRect();
    const originWidth = clampPortraitWidth(
      portraitSize?.width || pr.width,
      hr.width,
      hr.height,
    );
    if (portraitPos == null) {
      const left = ((pr.left + pr.width / 2) - hr.left) / Math.max(1, hr.width) * 100;
      const top = ((pr.top + pr.height / 2) - hr.top) / Math.max(1, hr.height) * 100;
      setPortraitPos({ left, top });
    }
    portraitResizeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originWidth,
      heroW: Math.max(1, hr.width),
      heroH: Math.max(1, hr.height),
      edge: edge || "se",
    };
    portraitDragRef.current.suppressClick = true;
    portraitDragRef.current.moved = true;
    setPortraitSize({ width: originWidth });
    setPortraitResizing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch { /* ignore */ }

    const onMove = (ev) => {
      const st = portraitResizeRef.current;
      if (!st.active || (st.pointerId != null && ev.pointerId !== st.pointerId)) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      const ed = st.edge || "se";
      let nextWidth = st.originWidth;
      if (ed === "e") nextWidth = st.originWidth + dx;
      else if (ed === "w") nextWidth = st.originWidth - dx;
      else if (ed === "s") nextWidth = st.originWidth + dy * (3 / 4);
      else if (ed === "n") nextWidth = st.originWidth - dy * (3 / 4);
      else if (ed === "se") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy * (3 / 4);
        nextWidth = st.originWidth + delta;
      } else if (ed === "sw") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? -dx : dy * (3 / 4);
        nextWidth = st.originWidth + delta;
      } else if (ed === "ne") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : -dy * (3 / 4);
        nextWidth = st.originWidth + delta;
      } else if (ed === "nw") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? -dx : -dy * (3 / 4);
        nextWidth = st.originWidth + delta;
      }
      setPortraitSize({
        width: clampPortraitWidth(nextWidth, st.heroW, st.heroH),
      });
    };
    const onUp = (ev) => {
      const st = portraitResizeRef.current;
      if (st.pointerId != null && ev.pointerId !== st.pointerId) return;
      st.active = false;
      setPortraitResizing(false);
      try {
        if (ev.currentTarget?.releasePointerCapture) {
          ev.currentTarget.releasePointerCapture(ev.pointerId);
        }
      } catch { /* ignore */ }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  /* Step4: CSS 전체화면 — 브라우저 Fullscreen API 사용 안 함 (탈출 꼬임 방지) */
  const exitDeceasedFullscreen = () => {
    const prev = deceasedPanelPreFsRef.current;
    if (prev?.pos) setDeceasedPanelPos(prev.pos);
    if (prev?.size) setDeceasedPanelSize(prev.size);
    deceasedPanelPreFsRef.current = null;
    deceasedPanelFullscreenRef.current = false;
    setDeceasedPanelFullscreen(false);
  };

  const enterDeceasedFullscreen = () => {
    deceasedPanelPreFsRef.current = {
      pos: deceasedPanelPos,
      size: deceasedPanelSize,
    };
    deceasedPanelDragRef.current.active = false;
    deceasedPanelResizeRef.current.active = false;
    setDeceasedPanelDragging(false);
    setDeceasedPanelResizing(false);
    deceasedPanelFullscreenRef.current = true;
    setDeceasedPanelFullscreen(true);
  };

  const toggleDeceasedFullscreen = () => {
    if (deceasedPanelFullscreenRef.current) exitDeceasedFullscreen();
    else enterDeceasedFullscreen();
  };

  /* 인히어로: 제목 바 드래그 — 히어로 % 좌표 */
  const onDeceasedPanelBarPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    if (e.target?.closest?.("button")) return;
    if (deceasedPanelResizeRef.current.active) return;
    if (deceasedPanelFullscreenRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const hero = heroRef.current;
    const panel = deceasedPlayerRef.current;
    if (!hero || !panel) return;
    const hr = hero.getBoundingClientRect();
    const heroW = Math.max(1, hr.width);
    const heroH = Math.max(1, hr.height);
    const panelW = clampDeceasedPanelWidth(
      deceasedPanelSize?.width
        || panel.getBoundingClientRect().width
        || getDefaultDeceasedPanelWidth(heroW),
      heroW,
    );
    const pos = clampDeceasedPanelPos(
      normalizeInHeroPanelPos(deceasedPanelPos, heroW, panelW),
      panelW,
      heroW,
      heroH,
    );
    deceasedPanelDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: pos.left,
      originTop: pos.top,
      heroW,
      heroH,
      panelW,
    };
    setDeceasedPanelPos(pos);
    setDeceasedPanelDragging(true);

    const onMove = (ev) => {
      const st = deceasedPanelDragRef.current;
      if (!st.active || (st.pointerId != null && ev.pointerId !== st.pointerId)) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      const next = clampDeceasedPanelPos(
        {
          left: st.originLeft + (dx / st.heroW) * 100,
          top: st.originTop + (dy / st.heroH) * 100,
        },
        st.panelW,
        st.heroW,
        st.heroH,
      );
      setDeceasedPanelPos(next);
    };
    const onUp = (ev) => {
      const st = deceasedPanelDragRef.current;
      if (st.pointerId != null && ev.pointerId !== st.pointerId) return;
      st.active = false;
      setDeceasedPanelDragging(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  /* 인히어로: 상하좌우·모서리 핸들로 너비 조절 (16:9, 좌/상 핸들은 위치도 보정) */
  const onDeceasedPanelResizePointerDown = (e, edge = "se") => {
    if (e.button != null && e.button !== 0) return;
    if (deceasedPanelDragRef.current.active) return;
    if (deceasedPanelFullscreenRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const panel = deceasedPlayerRef.current;
    const hero = heroRef.current;
    if (!panel || !hero) return;
    const hr = hero.getBoundingClientRect();
    const heroW = Math.max(1, hr.width);
    const heroH = Math.max(1, hr.height);
    const originWidth = clampDeceasedPanelWidth(
      deceasedPanelSize?.width
        || panel.getBoundingClientRect().width
        || getDefaultDeceasedPanelWidth(heroW),
      heroW,
    );
    const pos = clampDeceasedPanelPos(
      normalizeInHeroPanelPos(deceasedPanelPos, heroW, originWidth),
      originWidth,
      heroW,
      heroH,
    );
    deceasedPanelResizeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originWidth,
      originLeft: pos.left,
      originTop: pos.top,
      heroW,
      heroH,
      edge: edge || "se",
    };
    setDeceasedPanelPos(pos);
    setDeceasedPanelSize({ width: originWidth });
    setDeceasedPanelResizing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch { /* ignore */ }

    const onMove = (ev) => {
      const st = deceasedPanelResizeRef.current;
      if (!st.active || (st.pointerId != null && ev.pointerId !== st.pointerId)) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      const ed = st.edge || "se";
      let nextWidth = st.originWidth;

      if (ed === "e") {
        nextWidth = st.originWidth + dx;
      } else if (ed === "w") {
        nextWidth = st.originWidth - dx;
      } else if (ed === "s") {
        nextWidth = st.originWidth + dy * (16 / 9);
      } else if (ed === "n") {
        nextWidth = st.originWidth - dy * (16 / 9);
      } else if (ed === "se") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy * (16 / 9);
        nextWidth = st.originWidth + delta;
      } else if (ed === "sw") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? -dx : dy * (16 / 9);
        nextWidth = st.originWidth + delta;
      } else if (ed === "ne") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : -dy * (16 / 9);
        nextWidth = st.originWidth + delta;
      } else if (ed === "nw") {
        const delta = Math.abs(dx) >= Math.abs(dy) ? -dx : -dy * (16 / 9);
        nextWidth = st.originWidth + delta;
      }

      nextWidth = clampDeceasedPanelWidth(nextWidth, st.heroW);
      let nextLeft = st.originLeft;
      let nextTop = st.originTop;
      if (ed.includes("w")) {
        nextLeft = st.originLeft + ((st.originWidth - nextWidth) / st.heroW) * 100;
      }
      if (ed.includes("n")) {
        const originH = st.originWidth * (9 / 16);
        const nextH = nextWidth * (9 / 16);
        nextTop = st.originTop + ((originH - nextH) / st.heroH) * 100;
      }
      const clamped = clampDeceasedPanelPos(
        { left: nextLeft, top: nextTop },
        nextWidth,
        st.heroW,
        st.heroH,
      );
      setDeceasedPanelSize({ width: nextWidth });
      setDeceasedPanelPos(clamped);
    };
    const onUp = (ev) => {
      const st = deceasedPanelResizeRef.current;
      if (st.pointerId != null && ev.pointerId !== st.pointerId) return;
      st.active = false;
      setDeceasedPanelResizing(false);
      try {
        if (ev.currentTarget?.releasePointerCapture) {
          ev.currentTarget.releasePointerCapture(ev.pointerId);
        }
      } catch { /* ignore */ }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  /* body 포털 인히어로 좌표 동기화 (스크롤/리사이즈/위치·크기 변경) */
  useLayoutEffect(() => {
    if (!heroDeceasedActive || deceasedPanelFullscreen) return undefined;
    const update = () => {
      const hero = heroRef.current;
      if (!hero) return;
      const hr = hero.getBoundingClientRect();
      const expandedLike = heroExpanded || !!heroGeom || heroCssAnim;
      const heroW = hr.width || (typeof window !== "undefined" ? window.innerWidth : 640);
      // 펼침·펼침 애니메이션 중에는 뷰포트 높이/상단 고정 → 히어로 보간으로 좌표가 깜빡이지 않게
      const heroH = expandedLike
        ? (typeof window !== "undefined" ? window.innerHeight : hr.height)
        : hr.height;
      const leftBase = hr.left;
      const topBase = expandedLike ? 0 : hr.top;
      const width = clampDeceasedPanelWidth(
        deceasedPanelSize?.width || getDefaultDeceasedPanelWidth(heroW, heroH),
        heroW,
      );
      const pos = clampDeceasedPanelPos(
        normalizeInHeroPanelPos(deceasedPanelPos, heroW, width),
        width,
        heroW,
        heroH,
      );
      setDeceasedInHeroBox({
        left: leftBase + (pos.left / 100) * heroW,
        top: topBase + (pos.top / 100) * heroH,
        width,
      });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (ro && heroRef.current) ro.observe(heroRef.current);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      ro?.disconnect();
    };
  }, [heroDeceasedActive, deceasedPanelFullscreen, deceasedPanelPos, deceasedPanelSize, heroExpanded, heroGeom, heroCssAnim]);

  useEffect(() => () => {
    if (deceasedFadeTimerRef.current) clearTimeout(deceasedFadeTimerRef.current);
  }, []);

  useEffect(() => {
    if (!heroDeceasedActive) return undefined;
    const el = heroDeceasedVideoRef.current;
    if (!el || typeof el.play !== "function") return undefined;
    const p = el.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
    return undefined;
  }, [heroDeceasedActive, primaryDeceasedVideo?.id]);

  /* 파일 영상 음량 — YouTube는 DeceasedYoutubeEmbed 내부에서 처리 */
  useEffect(() => {
    if (!heroDeceasedActive) return;
    const el = heroDeceasedVideoRef.current;
    if (!el) return;
    const v = clampVolumePercent(deceasedVolume) / 100;
    try {
      el.volume = v;
      el.muted = deceasedMuted || v === 0;
    } catch { /* ignore */ }
  }, [heroDeceasedActive, deceasedVolume, deceasedMuted, primaryDeceasedVideo?.id]);

  /* 고인 음성 — 재생·음량 (영상과 독립, 동시 가능) */
  useEffect(() => {
    if (!heroDeceasedAudioActive) return undefined;
    const el = heroDeceasedAudioRef.current;
    if (!el || typeof el.play !== "function") return undefined;
    const p = el.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
    return undefined;
  }, [heroDeceasedAudioActive, approvedDeceasedAudio?.id]);

  useEffect(() => {
    if (!heroDeceasedAudioActive) return;
    const el = heroDeceasedAudioRef.current;
    if (!el) return;
    const v = clampVolumePercent(deceasedAudioVolume) / 100;
    try {
      el.volume = v;
      el.muted = deceasedAudioMuted || v === 0;
    } catch { /* ignore */ }
  }, [heroDeceasedAudioActive, deceasedAudioVolume, deceasedAudioMuted, approvedDeceasedAudio?.id]);

  /* 영상·음성 모두 닫히면 BGM 복귀 */
  useEffect(() => {
    if (heroDeceasedActive || heroDeceasedAudioActive) return;
    if (!deceasedWasBgmPlaying.current) return;
    deceasedWasBgmPlaying.current = false;
    playBgmBuffer(bgmOffset.current || 0);
  }, [heroDeceasedActive, heroDeceasedAudioActive]);

  useEffect(() => () => {
    if (deceasedAudioFadeTimerRef.current) clearTimeout(deceasedAudioFadeTimerRef.current);
  }, []);

  /* 음성 패널 인히어로 위치 동기화 */
  useEffect(() => {
    if (!heroDeceasedAudioActive) return undefined;
    const update = () => {
      const hero = heroRef.current;
      if (!hero) return;
      const hr = hero.getBoundingClientRect();
      const expandedLike = heroExpanded || !!heroGeom || heroCssAnim;
      const heroW = Math.max(1, hr.width || (typeof window !== "undefined" ? window.innerWidth : 640));
      const heroH = expandedLike
        ? (typeof window !== "undefined" ? window.innerHeight : hr.height)
        : Math.max(1, hr.height);
      const leftBase = hr.left;
      const topBase = expandedLike ? 0 : hr.top;
      const width = Math.min(heroW - 24, deceasedAudioInHeroBox?.width || getDefaultAudioPanelWidth(heroW));
      const pos = clampDeceasedPanelPos(
        normalizeInHeroPanelPos(deceasedAudioPanelPos, heroW, width),
        width,
        heroW,
        heroH,
      );
      setDeceasedAudioInHeroBox({
        left: leftBase + (pos.left / 100) * heroW,
        top: topBase + (pos.top / 100) * heroH,
        width,
      });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (ro && heroRef.current) ro.observe(heroRef.current);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      ro?.disconnect();
    };
  }, [heroDeceasedAudioActive, deceasedAudioPanelPos, heroExpanded, heroGeom, heroCssAnim]);

  useEffect(() => {
    if (!heroDeceasedActive) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (deceasedPanelFullscreenRef.current) exitDeceasedFullscreen();
        else stopHeroDeceasedVideo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [heroDeceasedActive]);

  useEffect(() => {
    if (!heroDeceasedAudioActive) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      // 영상 전체화면 중이면 영상 핸들러가 우선
      if (deceasedPanelFullscreenRef.current) return;
      e.preventDefault();
      stopHeroDeceasedAudio();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [heroDeceasedAudioActive]);

  const onDeceasedAudioPanelBarPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    if (e.target?.closest?.("button, input")) return;
    e.preventDefault();
    e.stopPropagation();
    const hero = heroRef.current;
    const panel = deceasedAudioPlayerRef.current;
    if (!hero || !panel) return;
    const hr = hero.getBoundingClientRect();
    const heroW = Math.max(1, hr.width);
    const heroH = Math.max(1, hr.height);
    const panelW = Math.min(
      heroW - 24,
      deceasedAudioInHeroBox?.width || panel.getBoundingClientRect().width || getDefaultAudioPanelWidth(heroW),
    );
    const pos = clampDeceasedPanelPos(
      normalizeInHeroPanelPos(deceasedAudioPanelPos, heroW, panelW),
      panelW,
      heroW,
      heroH,
    );
    deceasedAudioDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: pos.left,
      originTop: pos.top,
      heroW,
      heroH,
      panelW,
    };
    setDeceasedAudioPanelPos(pos);
    setDeceasedAudioDragging(true);
    const onMove = (ev) => {
      const st = deceasedAudioDragRef.current;
      if (!st.active) return;
      if (st.pointerId != null && ev.pointerId !== st.pointerId) return;
      const dx = ((ev.clientX - st.startX) / st.heroW) * 100;
      const dy = ((ev.clientY - st.startY) / st.heroH) * 100;
      const next = clampDeceasedPanelPos(
        { left: st.originLeft + dx, top: st.originTop + dy },
        st.panelW,
        st.heroW,
        st.heroH,
      );
      setDeceasedAudioPanelPos(next);
      const heroEl = heroRef.current;
      if (heroEl) {
        const r = heroEl.getBoundingClientRect();
        setDeceasedAudioInHeroBox({
          left: r.left + (next.left / 100) * r.width,
          top: r.top + (next.top / 100) * r.height,
          width: st.panelW,
        });
      }
    };
    const onUp = (ev) => {
      const st = deceasedAudioDragRef.current;
      if (st.pointerId != null && ev.pointerId !== st.pointerId) return;
      deceasedAudioDragRef.current.active = false;
      setDeceasedAudioDragging(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // 곡 전환: 이전 소스 중지 후, 재생 중이었으면 새 곡만 이어서
  useEffect(() => {
    bgmBufferRef.current = null;
    bgmOffset.current = 0;
    if (!bgmUrl) {
      stopAllBgmSources();
      bgmPlayingRef.current = false;
      setBgmPlaying(false);
      return undefined;
    }
    const shouldContinue = bgmContinueRef.current || bgmPlayingRef.current;
    bgmContinueRef.current = false;
    if (shouldContinue) {
      playBgmBuffer(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bgmUrl]);

  // 입장 후 자동재생 1회만 — 곡 전환은 위 continue effect가 담당 (중복 시작 방지)
  useEffect(() => {
    if (!admitted || !bgmUrl) return undefined;
    if (room?.bgm_autoplay === false) return undefined;
    if (bgmAutostartDoneRef.current || bgmPlayingRef.current) return undefined;
    bgmAutostartDoneRef.current = true;

    let cancelled = false;

    const startBgm = async () => {
      const started = await playBgmBuffer(0);
      if (!cancelled && !started) {
        bgmAutostartDoneRef.current = false; // 실패 시 제스처로 재시도
        setBgmAwaitingTap(true);
      }
    };

    startBgm();

    const onGesture = () => {
      if (bgmPlayingRef.current) return;
      bgmAutostartDoneRef.current = true;
      playBgmBuffer(bgmOffset.current || 0);
    };
    document.addEventListener("pointerdown", onGesture, { once: true, passive: true });
    document.addEventListener("keydown", onGesture, { once: true });

    return () => {
      cancelled = true;
      document.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("keydown", onGesture);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admitted, bgmUrl, room?.bgm_autoplay]);

  useEffect(() => {
    return () => {
      bgmPlayGenRef.current += 1;
      stopAllBgmSources();
      if (bgmAcRef.current) {
        try { bgmAcRef.current.close(); } catch {}
        bgmAcRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const appliedTemplate = useMemo(() => {
    const template = room?.template || "classic";
    return PUBLIC_TEMPLATE_IDS.includes(template) ? template : "classic";
  }, [room?.template]);

  const theme = useMemo(() => getPublicTemplateTheme(appliedTemplate), [appliedTemplate]);
  const themeVars = useMemo(() => publicThemeCssVars(theme), [theme]);
  const usesTemplateHero = !room?.bg_image_url;
  const portraitFit = useMemo(() => {
    if (!usesTemplateHero) return { mode: "scene" };
    return getPublicTemplatePortraitFit(appliedTemplate);
  }, [usesTemplateHero, appliedTemplate]);
  const isFramePortrait = portraitFit.mode === "frame" && !!portraitFit.slot;
  const heroMorphing = !!(heroDragging || heroGeom);

  // 배경영상 URL·트랙 변경 시 로드 상태만 리셋 — early return 이전 훅 고정
  const bgVideoTracksSig = Array.isArray(room?.bg_videos)
    ? room.bg_videos.map((t) => `${t?.id}:${t?.is_active ? 1 : 0}:${t?.file_url || ""}`).join("|")
    : "";
  useEffect(() => {
    setBgVideoLoaded(false);
  }, [room?.id, room?.bg_hero_type, room?.bg_video_url, bgVideoTracksSig]);

  // 전체화면 전환 애니메이션 중에는 확대 사진 닫기
  useEffect(() => {
    if (heroMorphing) setPortraitCovering(false);
  }, [heroMorphing]);

  /* 펼침 정착 시 기준 크기 보관 (접기 from) */
  useEffect(() => {
    if (!heroExpanded || heroGeom || heroDragging) return undefined;
    const sync = () => {
      heroFsGeomRef.current = { top: 0, height: window.innerHeight };
    };
    sync();
    return undefined;
  }, [heroExpanded, heroGeom, heroDragging]);

  // 템플릿별 Hero 오버레이 — 배경 이미지가 선명하도록 불투명 틴트 제거
  const templateHeroOverlay = "transparent";

  const handleCopyShareUrl = async () => {
    const shareUrl = getPublicShareUrl(id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert("공개 추모관 주소가 복사되었습니다.");
    } catch {
      window.prompt("공개 추모관 주소를 복사하세요:", shareUrl);
    }
  };

  /* ── 히어로: 밀어 펼침 (팝업 아님, 레이아웃 슬롯 고정) ── */
  const getCollapsedHeroH = useCallback(() => {
    if (typeof window === "undefined") return 440;
    return Math.round(Math.min(520, Math.max(400, window.innerHeight * 0.48)));
  }, []);

  const clearHeroAnimTimer = useCallback(() => {
    if (heroAnimTimerRef.current) {
      window.clearTimeout(heroAnimTimerRef.current);
      heroAnimTimerRef.current = null;
    }
  }, []);

  const cancelHeroTween = useCallback(() => {
    if (heroTweenRafRef.current) {
      cancelAnimationFrame(heroTweenRafRef.current);
      heroTweenRafRef.current = 0;
    }
  }, []);

  /** 스크롤 잠금을 애니메이션 시작 전에 동기 적용 — 스크롤바 보정으로 좌우 밀림 방지 */
  const lockHeroScrollNow = useCallback(() => {
    if (heroScrollLockRef.current) return;
    const body = document.body;
    const html = document.documentElement;
    const scrollY = window.scrollY;
    /* overflow:hidden 시 스크롤바가 사라지며 콘텐츠가 오른쪽으로 넓어짐 → 펼침=우측, 접힘=좌측 밀림 */
    const scrollbarW = Math.max(0, window.innerWidth - html.clientWidth);
    heroScrollLockRef.current = {
      scrollY,
      scrollbarW,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      bodyOverflow: body.style.overflow,
      bodyPaddingRight: body.style.paddingRight,
      htmlOverflow: html.style.overflow,
    };
    html.style.setProperty("--hero-scrollbar-comp", `${scrollbarW}px`);
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    if (scrollbarW > 0) body.style.paddingRight = `${scrollbarW}px`;
    html.style.overflow = "hidden";
  }, []);

  const unlockHeroScrollNow = useCallback(() => {
    const prev = heroScrollLockRef.current;
    if (!prev) return;
    heroScrollLockRef.current = null;
    const body = document.body;
    const html = document.documentElement;
    html.style.removeProperty("--hero-scrollbar-comp");
    body.style.position = prev.bodyPosition;
    body.style.top = prev.bodyTop;
    body.style.left = prev.bodyLeft;
    body.style.right = prev.bodyRight;
    body.style.width = prev.bodyWidth;
    body.style.overflow = prev.bodyOverflow;
    body.style.paddingRight = prev.bodyPaddingRight;
    html.style.overflow = prev.htmlOverflow;
    window.scrollTo(0, prev.scrollY);
  }, []);

  const applyHeroAnimVars = useCallback((top, height) => {
    const el = heroRef.current;
    if (!el) return;
    el.style.setProperty("--hero-anim-top", `${top}px`);
    el.style.setProperty("--hero-anim-height", `${height}px`);
  }, []);

  const clearHeroAnimVars = useCallback(() => {
    const el = heroRef.current;
    if (!el) return;
    el.style.willChange = "";
    el.style.removeProperty("--hero-anim-top");
    el.style.removeProperty("--hero-anim-height");
  }, []);

  /** 펼침·접기 공통: CSS 변수 DOM 보간 (마스크 없음 · 프레임당 setState 없음) */
  const animateHeroTo = useCallback((targetGeom, onDone, durationMs, opts = {}) => {
    clearHeroAnimTimer();
    cancelHeroTween();
    if (heroDragRafRef.current) {
      cancelAnimationFrame(heroDragRafRef.current);
      heroDragRafRef.current = 0;
    }
    heroPendingGeomRef.current = null;

    const isCollapse = !!opts.collapse;
    let from;
    if (opts.from && opts.from.height > 0) {
      from = { top: opts.from.top || 0, height: opts.from.height };
    } else if (heroGeomRef.current?.height > 0) {
      from = { top: heroGeomRef.current.top || 0, height: heroGeomRef.current.height };
    } else if (isCollapse && heroFsGeomRef.current?.height > 0) {
      from = { top: heroFsGeomRef.current.top || 0, height: heroFsGeomRef.current.height };
    } else {
      const rect = heroRef.current?.getBoundingClientRect();
      from = rect
        ? { top: rect.top, height: rect.height }
        : { top: targetGeom.top, height: targetGeom.height };
    }

    if (prefersReduced) {
      setHeroCssAnim(false);
      setHeroDragging(false);
      setHeroNoTransition(true);
      heroGeomRef.current = null;
      setHeroGeom(null);
      clearHeroAnimVars();
      onDone?.();
      requestAnimationFrame(() => setHeroNoTransition(false));
      return;
    }

    const dist = Math.abs(targetGeom.top - from.top) + Math.abs(targetGeom.height - from.height);
    const dur = Math.round(clamp(
      durationMs ?? durationFromVelocity(dist, 420),
      HERO_ANIM_MS_MIN,
      HERO_ANIM_MS_MAX,
    ));
    heroAnimMsRef.current = dur;
    setHeroAnimMs(dur);

    lockHeroScrollNow();
    setHeroNoTransition(true);
    setHeroDragging(true);
    setHeroCssAnim(true);
    heroGeomRef.current = from;
    setHeroGeom(from);

    const el = heroRef.current;
    if (el) {
      el.style.transition = "none";
      el.style.willChange = "top, height";
    }
    applyHeroAnimVars(from.top, from.height);

    const t0 = performance.now();
    const tick = (now) => {
      const t = clamp((now - t0) / dur, 0, 1);
      const e = easeInOutCubic(t);
      const top = lerp(from.top, targetGeom.top, e);
      const height = lerp(from.height, targetGeom.height, e);
      heroGeomRef.current = { top, height };
      applyHeroAnimVars(top, height);
      if (t < 1) {
        heroTweenRafRef.current = requestAnimationFrame(tick);
        return;
      }
      heroTweenRafRef.current = 0;
      applyHeroAnimVars(targetGeom.top, targetGeom.height);
      heroGeomRef.current = { top: targetGeom.top, height: targetGeom.height };
      if (!isCollapse) {
        heroFsGeomRef.current = { top: 0, height: targetGeom.height };
      }

      if (isCollapse) {
        /* 접기 마무리: 슬롯 스냅 → flushSync로 absolute 전환 → 그다음 변수/unlock 정리 */
        setHeroHandoffLock(true);
        setHeroNoTransition(true);
        const slot = heroSlotRef.current?.getBoundingClientRect();
        const snapTop = slot?.top ?? targetGeom.top;
        const snapH = slot?.height ?? targetGeom.height;
        applyHeroAnimVars(snapTop, snapH);
        heroGeomRef.current = { top: snapTop, height: snapH };
        requestAnimationFrame(() => {
          flushSync(() => {
            heroGeomRef.current = null;
            setHeroGeom(null);
            setHeroCssAnim(false);
            setHeroDragging(false);
          });
          clearHeroAnimVars();
          requestAnimationFrame(() => {
            setHeroHandoffLock(false);
            requestAnimationFrame(() => {
              setHeroNoTransition(false);
              heroAnimMsRef.current = HERO_ANIM_MS_DEFAULT;
              setHeroAnimMs(HERO_ANIM_MS_DEFAULT);
            });
          });
        });
        return;
      }

      /* 펼침 마무리: 전체화면 스냅 → flushSync로 정착 → 변수 제거 (한 프레임 번쩍 방지) */
      applyHeroAnimVars(targetGeom.top, targetGeom.height);
      heroFsGeomRef.current = { top: 0, height: targetGeom.height };
      requestAnimationFrame(() => {
        setHeroNoTransition(true);
        onDone?.();
        flushSync(() => {
          heroGeomRef.current = null;
          setHeroGeom(null);
          setHeroCssAnim(false);
          setHeroDragging(false);
          setHeroExpanded(true);
        });
        clearHeroAnimVars();
        requestAnimationFrame(() => {
          setHeroNoTransition(false);
          heroAnimMsRef.current = HERO_ANIM_MS_DEFAULT;
          setHeroAnimMs(HERO_ANIM_MS_DEFAULT);
        });
      });
    };
    heroTweenRafRef.current = requestAnimationFrame(tick);
  }, [
    applyHeroAnimVars,
    cancelHeroTween,
    clearHeroAnimTimer,
    clearHeroAnimVars,
    lockHeroScrollNow,
    prefersReduced,
  ]);

  const geomFromProgress = useCallback((st, progress) => {
    const vh = window.innerHeight;
    const p = clamp(progress, 0, 1);
    if (!st.startExpanded) {
      return {
        top: lerp(st.originTop, 0, p),
        height: lerp(st.originH, vh, p),
      };
    }
    return {
      top: lerp(0, st.slotTop, p),
      height: lerp(vh, st.targetH, p),
    };
  }, []);

  const readFingerVelocity = useCallback((st, clientY) => {
    const now = performance.now();
    const samples = st.samples || [];
    samples.push({ y: clientY, t: now });
    while (samples.length > 1 && now - samples[0].t > HERO_SAMPLE_MS) samples.shift();
    st.samples = samples;
    st.lastY = clientY;
    st.lastT = now;
    if (samples.length < 2) return 0;
    const a = samples[0];
    const b = samples[samples.length - 1];
    const dt = Math.max(b.t - a.t, 1);
    return ((b.y - a.y) / dt) * 1000;
  }, []);

  const expandHero = useCallback(() => {
    clearHeroAnimTimer();
    cancelHeroTween();
    setHeroPanelMinimized(true);
    lockHeroScrollNow();
    const vh = window.innerHeight;
    const el = heroRef.current;
    const rect = el?.getBoundingClientRect();
    if (!rect || prefersReduced) {
      setHeroCssAnim(false);
      setHeroDragging(false);
      setHeroGeom(null);
      heroFsGeomRef.current = { top: 0, height: vh };
      setHeroExpanded(true);
      return;
    }
    const from = { top: rect.top, height: rect.height };
    const dist = Math.abs(from.top) + Math.abs(vh - from.height);
    /* 크기 변수를 먼저 심고 cssAnim을 커밋한 뒤 펼침 — 시작 프레임 번쩍 방지 */
    applyHeroAnimVars(from.top, from.height);
    flushSync(() => {
      setHeroNoTransition(true);
      setHeroDragging(true);
      setHeroCssAnim(true);
      heroGeomRef.current = from;
      setHeroGeom(from);
    });
    applyHeroAnimVars(from.top, from.height);
    setHeroExpanded(true);
    animateHeroTo(
      { top: 0, height: vh },
      undefined,
      durationFromVelocity(dist, 420),
      { from },
    );
  }, [
    animateHeroTo,
    applyHeroAnimVars,
    cancelHeroTween,
    clearHeroAnimTimer,
    lockHeroScrollNow,
    prefersReduced,
  ]);

  const collapseHero = useCallback((fromOverride = null) => {
    clearHeroAnimTimer();
    cancelHeroTween();
    setHeroPanelTab(null);
    setHeroPanelMinimized(true);
    lockHeroScrollNow();
    const slotRect = heroSlotRef.current?.getBoundingClientRect();
    const targetTop = slotRect?.top ?? 56;
    const targetH = getCollapsedHeroH();
    const target = { top: targetTop, height: targetH };
    const fs = heroFsGeomRef.current;
    const from = fromOverride && fromOverride.height > 0
      ? { top: fromOverride.top || 0, height: fromOverride.height }
      : (heroGeomRef.current && heroGeomRef.current.height > 0
        ? { top: heroGeomRef.current.top, height: heroGeomRef.current.height }
        : { top: fs.top || 0, height: fs.height || window.innerHeight });
    if (prefersReduced) {
      setHeroCssAnim(false);
      setHeroDragging(false);
      setHeroNoTransition(true);
      setHeroGeom(null);
      heroGeomRef.current = null;
      clearHeroAnimVars();
      setHeroExpanded(false);
      requestAnimationFrame(() => setHeroNoTransition(false));
      return;
    }
    const dist = Math.abs(target.top - from.top) + Math.abs(target.height - from.height);
    setHeroNoTransition(true);
    setHeroDragging(true);
    setHeroCssAnim(true);
    /* 접힌 레이아웃 선적용 — 종료 시 is-expanded 해제 번쩍 제거 */
    setHeroExpanded(false);
    heroGeomRef.current = from;
    setHeroGeom(from);
    applyHeroAnimVars(from.top, from.height);
    animateHeroTo(
      target,
      undefined,
      durationFromVelocity(dist, 380),
      { collapse: true, from },
    );
  }, [
    animateHeroTo,
    applyHeroAnimVars,
    cancelHeroTween,
    clearHeroAnimTimer,
    clearHeroAnimVars,
    getCollapsedHeroH,
    lockHeroScrollNow,
    prefersReduced,
  ]);

  const toggleHero = useCallback(() => {
    if (heroExpanded) collapseHero();
    else expandHero();
  }, [heroExpanded, collapseHero, expandHero]);

  /** 전체화면에서 헌화/메시지 패널 열기 (접혀 있으면 먼저 펼침, 최소화 해제) */
  const openMemorialPanel = useCallback((tab) => {
    setShowGuestbook(true);
    setHeroPanelMinimized(false);
    setHeroPanelTab(tab);
    if (!heroExpanded) expandHero();
  }, [heroExpanded, expandHero]);

  useEffect(() => () => {
    clearHeroAnimTimer();
    cancelHeroTween();
  }, [clearHeroAnimTimer, cancelHeroTween]);

  /* 스크롤 잠금 — overlay 시작/종료에만 1회 (스크롤바 보정 포함) */
  useEffect(() => {
    const shouldLock = !!(heroExpanded || heroDragging || heroGeom || heroCssAnim || heroHandoffLock);
    if (shouldLock) {
      lockHeroScrollNow();
      return undefined;
    }
    unlockHeroScrollNow();
    return undefined;
  }, [heroExpanded, heroDragging, heroGeom, heroCssAnim, heroHandoffLock, lockHeroScrollNow, unlockHeroScrollNow]);

  useEffect(() => {
    if (!(heroExpanded || heroDragging || heroGeom)) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (heroPanelTab) {
        setHeroPanelTab(null);
        return;
      }
      if (!heroPanelMinimized) {
        setHeroPanelMinimized(true);
        return;
      }
      collapseHero();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [heroExpanded, heroDragging, heroGeom, heroPanelTab, heroPanelMinimized, collapseHero]);

  const onHeroPointerDown = useCallback((e) => {
    if (e.button != null && e.button !== 0) return;
    /* 입력·버튼·하단 패널에서는 드래그/탭 제스처 시작 금지 */
    const t = e.target;
    if (t?.closest?.(
      "input, textarea, select, button, a, label, .public-hero-action-panel, .public-guestbook-form, [data-hero-interactive]",
    )) {
      return;
    }
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const slotTop = heroSlotRef.current?.getBoundingClientRect().top ?? rect.top;
    const targetH = getCollapsedHeroH();
    const travel = heroExpanded ? Math.max(1, slotTop) : Math.max(1, rect.top);
    const now = performance.now();
    /* 탭 순간 브라우저 크롬이 줄며 innerHeight가 커지기 전에 화면 크기 고정 */
    const freezeH = Math.round(rect.height || heroFsGeomRef.current.height || vh);
    const freeze = { top: Math.round(rect.top) || 0, height: freezeH };
    if (heroExpanded) {
      heroFsGeomRef.current = { top: 0, height: freezeH };
      heroGeomRef.current = freeze;
      setHeroNoTransition(true);
      setHeroGeom(freeze);
      el.style.transition = "none";
      el.style.top = `${freeze.top}px`;
      el.style.height = `${freeze.height}px`;
      el.style.maxHeight = `${freeze.height}px`;
      el.style.minHeight = `${freeze.height}px`;
    }
    heroPointerRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      moved: false,
      startExpanded: heroExpanded,
      originTop: freeze.top,
      originH: freeze.height,
      lastY: e.clientY,
      lastT: now,
      samples: [{ y: e.clientY, t: now }],
      progress: 0,
      travel,
      slotTop,
      targetH,
      vh: freezeH,
    };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }, [heroExpanded, getCollapsedHeroH]);

  const onHeroPointerMove = useCallback((e) => {
    const st = heroPointerRef.current;
    if (!st.active) return;
    const dy = e.clientY - st.startY;
    if (Math.abs(dy) > 8) st.moved = true;
    /* 접기(위로 밀기) 제스처는 보류 — 펼침(아래로 당기기)만 드래그 허용 */
    if (st.startExpanded) return;
    if (!st.moved) return;

    readFingerVelocity(st, e.clientY);

    const vh = st.vh || window.innerHeight;
    const raw = dy / st.travel;
    let progress;
    if (raw < 0) progress = rubberBand(raw, 1);
    else if (raw > 1) progress = 1 + rubberBand(raw - 1, 1);
    else progress = raw;

    st.progress = progress;
    const pVis = clamp(progress, 0, 1);
    let nextGeom = geomFromProgress(st, pVis);
    if (progress < 0 || progress > 1) {
      const over = progress < 0 ? progress : progress - 1;
      const band = rubberBand(over * st.travel, st.travel) * 0.55;
      nextGeom = {
        top: progress < 0 ? st.originTop - band : -Math.abs(band) * 0.12,
        height: progress < 0 ? st.originH : vh + Math.abs(band) * 0.06,
      };
    }
    heroPendingGeomRef.current = nextGeom;
    if (heroDragRafRef.current) return;
    heroDragRafRef.current = requestAnimationFrame(() => {
      heroDragRafRef.current = 0;
      const g = heroPendingGeomRef.current;
      if (!g) return;
      setHeroDragging(true);
      heroGeomRef.current = g;
      setHeroGeom(g);
    });
  }, [geomFromProgress, readFingerVelocity]);

  const onHeroPointerUp = useCallback((e) => {
    const st = heroPointerRef.current;
    if (!st.active) return;
    st.active = false;
    if (heroDragRafRef.current) {
      cancelAnimationFrame(heroDragRafRef.current);
      heroDragRafRef.current = 0;
    }
    if (heroPendingGeomRef.current) {
      setHeroDragging(true);
      setHeroGeom(heroPendingGeomRef.current);
      heroPendingGeomRef.current = null;
    }
    try {
      if (st.pointerId != null) heroRef.current?.releasePointerCapture(st.pointerId);
    } catch { /* ignore */ }

    const vh = st.vh || window.innerHeight;
    const velocity = readFingerVelocity(st, e.clientY);

    /* 전체화면: 드래그 접기 비활성 — 클릭(탭)으로만 접기 */
    if (st.startExpanded) {
      if (st.moved) {
        setHeroDragging(false);
        setHeroGeom(null);
        heroGeomRef.current = null;
        heroPendingGeomRef.current = null;
        return;
      }
      const t = e.target;
      if (t?.closest?.(
        "input, textarea, select, button, a, label, .public-hero-action-panel, .public-guestbook-form, [data-hero-interactive]",
      )) {
        setHeroDragging(false);
        setHeroGeom(null);
        heroGeomRef.current = null;
        heroPendingGeomRef.current = null;
        return;
      }
      if (heroPanelTab) {
        setHeroDragging(false);
        setHeroGeom(null);
        heroGeomRef.current = null;
        heroPendingGeomRef.current = null;
        setHeroPanelTab(null);
        return;
      }
      if (!heroPanelMinimized) {
        setHeroDragging(false);
        setHeroGeom(null);
        heroGeomRef.current = null;
        heroPendingGeomRef.current = null;
        setHeroPanelMinimized(true);
        return;
      }
      /* geom을 비우지 않고, 포인터다운에 고정한 크기로 접기 */
      collapseHero({ top: st.originTop, height: st.originH });
      return;
    }

    if (!st.moved) {
      setHeroDragging(false);
      setHeroGeom(null);
      const t = e.target;
      if (t?.closest?.(
        "input, textarea, select, button, a, label, .public-hero-action-panel, .public-guestbook-form, [data-hero-interactive]",
      )) {
        return;
      }
      toggleHero();
      return;
    }

    const progress = clamp(st.progress || 0, 0, 1);
    const flickExpand = velocity > HERO_FLICK_VX;
    const flickCancelExpand = velocity < -HERO_FLICK_VX;

    let commit;
    if (flickExpand) commit = true;
    else if (flickCancelExpand) commit = false;
    else {
      const projected = projectProgress(progress, velocity, st.travel);
      commit = projected >= 0.5;
    }

    const speed = Math.max(Math.abs(velocity), 260);

    if (commit) {
      setHeroPanelMinimized(true);
      const from = geomFromProgress(st, progress);
      const dist = Math.abs(from.top - 0) + Math.abs(from.height - vh);
      animateHeroTo(
        { top: 0, height: vh },
        () => setHeroExpanded(true),
        durationFromVelocity(dist, speed),
      );
    } else {
      const from = geomFromProgress(st, progress);
      const dist = Math.abs(from.top - st.originTop) + Math.abs(from.height - st.originH);
      animateHeroTo(
        { top: st.originTop, height: st.originH },
        undefined,
        durationFromVelocity(dist, speed),
      );
    }
  }, [
    toggleHero,
    collapseHero,
    animateHeroTo,
    geomFromProgress,
    readFingerVelocity,
    heroPanelTab,
    heroPanelMinimized,
  ]);

  const onHeroPointerCancel = useCallback(() => {
    const st = heroPointerRef.current;
    heroPointerRef.current.active = false;
    if (heroDragRafRef.current) {
      cancelAnimationFrame(heroDragRafRef.current);
      heroDragRafRef.current = 0;
    }
    heroPendingGeomRef.current = null;
    clearHeroAnimTimer();
    if (st.moved && !st.startExpanded && heroGeom) {
      animateHeroTo({ top: st.originTop, height: st.originH });
    } else if (st.moved && st.startExpanded) {
      animateHeroTo({ top: 0, height: window.innerHeight }, () => setHeroExpanded(true));
    } else {
      setHeroDragging(false);
      setHeroGeom(null);
    }
  }, [animateHeroTo, clearHeroAnimTimer, heroGeom]);

  const handlePass = useCallback(() => {
    setAdmitted(true);
    // 입장 클릭 = 사용자 제스처로 AudioContext 잠금 해제. 자동재생 effect와 중복되지 않게 플래그 설정
    if (bgmUrl && room?.bgm_autoplay !== false) {
      bgmAutostartDoneRef.current = true;
      playBgmBuffer(0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bgmUrl, room?.bgm_autoplay]);

  /* ── 분기 렌더 (변경 금지) ── */
  if (loading) {
    return (
      <main style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        minHeight: "100vh", background: T.cream, fontFamily: T.font,
      }}>
        <div style={{ textAlign: "center" }}>
          <div style={{
            width: 40, height: 40, borderRadius: "50%",
            border: "3px solid var(--eruso-navy-100)",
            borderTopColor: T.navy700,
            animation: "eruso-spin 0.7s linear infinite",
            margin: "0 auto 16px",
          }} />
          <style>{`@keyframes eruso-spin{to{transform:rotate(360deg)}}`}</style>
          <p style={{ color: T.ink500, fontSize: 14 }}>공개 추모관을 불러오는 중입니다…</p>
        </div>
      </main>
    );
  }

  if (errorMessage || !room) {
    const isPrivateBlocked = errorMessage === "private";
    return (
      <main style={{ minHeight: "100vh", background: T.cream, padding: 32, fontFamily: T.font }}>
        <button type="button" onClick={handleNavBack}
          style={{
            background: "none", border: `1px solid ${T.ink200}`, borderRadius: T.rSm,
            padding: "8px 14px", fontSize: 13, color: T.navy700, cursor: "pointer", fontFamily: T.font,
            display: "inline-flex", alignItems: "center", gap: 6,
          }}>
          <ArrowLeft size={14} weight="light" /> 돌아가기
        </button>
        {isPrivateBlocked ? (
          <div style={{
            marginTop: 24, maxWidth: 420,
            padding: "18px 20px", borderRadius: 2,
            background: "#fff", border: `1px solid ${T.ink200}`,
          }}>
            <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: T.navy900 }}>
              비공개 추모관입니다.
            </p>
            <p style={{ margin: "10px 0 16px", fontSize: 14, color: T.ink600, lineHeight: 1.6 }}>
              게스트는 공개 추모관만 이용할 수 있습니다. 회원으로 가입하시면 초대를 받거나
              권한이 있는 추모관에 입장할 수 있습니다.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link to="/signup" style={{
                display: "inline-flex", padding: "10px 16px", borderRadius: 2,
                background: T.navy700, color: "#fff", fontSize: 13, fontWeight: 600,
                textDecoration: "none",
              }}>
                회원가입 하기 →
              </Link>
              <Link to="/login" style={{
                display: "inline-flex", padding: "10px 16px", borderRadius: 2,
                border: `1px solid ${T.ink200}`, color: T.navy700, fontSize: 13, fontWeight: 600,
                textDecoration: "none", background: "#fff",
              }}>
                로그인
              </Link>
            </div>
          </div>
        ) : (
          <p style={{ color: T.danger, marginTop: 24, fontSize: 14 }}>
            {errorMessage || "공개 추모관 정보를 찾을 수 없습니다."}
          </p>
        )}
      </main>
    );
  }

  if (!admitted) return <AccessGate room={room} onPass={handlePass} />;

  /* ── 데이터 가공 ── */
  // 커스텀 배경이 있으면 사용, 없으면 적용된 양식 이미지 (템플릿 적용 시 bg 해제됨)
  const heroImage = room.bg_image_url
    ? getImageSrc(room.bg_image_url)
    : getPublicTemplateHeroImage(appliedTemplate);
  const portraitImage = room.image_url ? getImageSrc(room.image_url) : null;
  const deceased = String(room.title || "").trim()
    || String(room.deceased_name || "").trim()
    || String(room.memorial_name || "")
        .replace(/^고\s*|^故\s*/i, "")
        .replace(/\s*추모관.*$/i, "")
        .trim();
  const birthDate  = room.deceased_birth_date ? room.deceased_birth_date.slice(0, 10) : null;
  const deathDate  = room.deceased_death_date ? room.deceased_death_date.slice(0, 10) : null;
  /* 배경영상 — is_active(공개 재생 중) 컷만 재생. room URL 은 보조(구버전 API 호환) */
  const saveData = typeof navigator !== "undefined" && navigator.connection?.saveData;
  let customVideoSrc = null;
  let customPoster = null;
  if (room.bg_hero_type === "video") {
    const tracks = Array.isArray(room.bg_videos) ? room.bg_videos : [];
    const byFlag = tracks.find((t) => t && !!t.is_active && t.status === "ready" && t.file_url);
    const roomUrl = (room.bg_video_url || "").trim();
    const byRoomUrl = roomUrl
      ? tracks.find((t) => t && t.status === "ready" && (t.file_url || "").trim() === roomUrl)
      : null;
    const chosen = byFlag || byRoomUrl;
    const bust = (url, token) => {
      if (!url) return null;
      const abs = getBackendAssetUrl(url);
      if (!abs || token == null || token === "") return abs;
      const sep = abs.includes("?") ? "&" : "?";
      return `${abs}${sep}v=${encodeURIComponent(String(token))}`;
    };
    if (chosen?.file_url) {
      customVideoSrc = bust(chosen.file_url, chosen.id ?? chosen.file_url);
      customPoster = chosen.poster_url
        ? bust(chosen.poster_url, chosen.id ?? chosen.poster_url)
        : null;
    } else if (room.bg_video_status === "ready" && room.bg_video_url) {
      customVideoSrc = bust(room.bg_video_url, room.bg_video_url);
      customPoster = room.bg_video_poster_url
        ? bust(room.bg_video_poster_url, room.bg_video_url)
        : null;
    }
  }
  const customVideoReady = !!customVideoSrc;
  const templateVideo = (!room.bg_image_url && !customVideoReady)
    ? getPublicTemplateHeroVideo(appliedTemplate)
    : null;
  const bgVideoSrc = customVideoSrc || templateVideo?.src || null;
  const bgPosterImage = customVideoReady
    ? customPoster
    : (templateVideo?.poster || null);
  const hasVideo = !!bgVideoSrc && !saveData;

  /* description = 히어로 좌측 상단, middle_description = 하단 인생 이야기 */
  const heroDescription = (room.description || "")
    .replace(/\\n/g, "\n")
    .trim()
    .slice(0, 200);
  const lifeStoryText = (room.middle_description || "").replace(/\\n/g, "\n").trim();
  const dateLine =
    birthDate && deathDate
      ? `${birthDate} — ${deathDate}`
      : birthDate || deathDate || "";
  const photos     = (room.photos || []).slice(0, 8);
  const collapsedHeroH = getCollapsedHeroH();
  const heroIsOverlay = !!(heroExpanded || heroDragging || heroGeom || heroCssAnim);
  /* handoffLock은 스크롤만 유지 — 히어로는 이미 슬롯 absolute */
  const heroTransition = (prefersReduced || heroDragging || heroNoTransition)
    ? "none"
    : `height ${heroAnimMs}ms ${HERO_EASE}, top ${heroAnimMs}ms ${HERO_EASE}`;
  let heroTop = 0;
  let heroHeightCss = "100%";
  if (heroGeom) {
    heroTop = heroGeom.top;
    heroHeightCss = heroGeom.height;
  } else if (heroExpanded) {
    heroTop = 0;
    /* anim 목표(innerHeight)와 동일 단위 — 100dvh 전환 시 끊김 방지 */
    heroHeightCss = typeof window !== "undefined" ? window.innerHeight : "100dvh";
  }

  /* 고인 영상 플레이어 — body 포털 단일 인스턴스 (FS 전환·리사이즈에도 언마운트 없음) */
  const renderDeceasedPlayer = (fs) => {
    if (!primaryDeceasedVideo) return null;
    const mediaSrc = resolveDeceasedMediaSrc(primaryDeceasedVideo.file_url);
    const ytId = parseYoutubeId(primaryDeceasedVideo.file_url);
    if (!mediaSrc && !ytId) return null;
    const videoTitle = friendlyDeceasedVideoTitle(primaryDeceasedVideo, deceased);
    const panelWidth = deceasedInHeroBox?.width
      || clampDeceasedPanelWidth(
        deceasedPanelSize?.width || getDefaultDeceasedPanelWidth(
          heroRef.current?.getBoundingClientRect()?.width,
        ),
        heroRef.current?.getBoundingClientRect()?.width,
      );
    const mediaBlocked = deceasedPanelDragging || deceasedPanelResizing;
    return (
      <div
        ref={deceasedPlayerRef}
        className={`public-deceased-player${fs ? " is-fullscreen" : " is-in-hero"}`}
        role={fs ? "dialog" : undefined}
        aria-modal={fs ? "true" : undefined}
        aria-label={fs ? `${videoTitle} 전체화면` : undefined}
        data-hero-interactive
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        style={fs ? {
          position: "fixed",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#000",
          borderRadius: 0,
          overflow: "hidden",
          border: "none",
          boxShadow: "none",
          pointerEvents: "auto",
          zIndex: 100120,
          userSelect: "none",
          opacity: 1,
        } : {
          position: "fixed",
          left: deceasedInHeroBox.left,
          top: deceasedInHeroBox.top,
          width: panelWidth,
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(180deg, #141820 0%, #0b0d12 100%)",
          borderRadius: 2,
          overflow: "hidden",
          border: "1px solid rgba(199,166,91,0.35)",
          boxShadow: "0 16px 40px rgba(0,0,0,0.48), 0 0 0 1px rgba(255,255,255,0.04) inset",
          pointerEvents: deceasedPanelOpacity > 0.05 ? "auto" : "none",
          zIndex: 100110,
          userSelect: "none",
          touchAction: "none",
          opacity: deceasedPanelOpacity,
          transition: prefersReduced ? "none" : `opacity ${DECEASED_FADE_MS}ms ease`,
          willChange: "opacity",
        }}
      >
        <div
          className="public-deceased-player__bar"
          onPointerDown={onDeceasedPanelBarPointerDown}
          title={fs ? undefined : "밀어 이동 · 모서리로 크기 조절"}
          style={{
            display: "flex",
            flexDirection: "row",
            flexWrap: "nowrap",
            alignItems: "center",
            gap: 8,
            height: 48,
            minHeight: 48,
            maxHeight: 48,
            padding: "0 8px 0 10px",
            boxSizing: "border-box",
            overflow: "hidden",
            background: "linear-gradient(180deg, rgba(31,53,86,0.96) 0%, rgba(14,18,28,0.96) 100%)",
            borderBottom: "1px solid rgba(199,166,91,0.28)",
            cursor: fs ? "default" : (deceasedPanelDragging ? "grabbing" : "grab"),
            touchAction: fs ? "manipulation" : "none",
            flexShrink: 0,
          }}
        >
          {!fs && (
            <span
              aria-hidden
              style={{
                display: "inline-flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 3,
                width: 12,
                flex: "0 0 auto",
                opacity: 0.5,
              }}
            >
              <span style={{ width: 12, height: 2, borderRadius: 2, background: "#C7A65B" }} />
              <span style={{ width: 12, height: 2, borderRadius: 2, background: "#C7A65B" }} />
              <span style={{ width: 12, height: 2, borderRadius: 2, background: "#C7A65B" }} />
            </span>
          )}
          <span
            aria-hidden
            style={{
              width: 28,
              height: 28,
              borderRadius: 2,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(199,166,91,0.18)",
              border: "1px solid rgba(199,166,91,0.4)",
              color: "#C7A65B",
              flex: "0 0 auto",
            }}
          >
            <VideoCamera size={15} weight="fill" />
          </span>
          <span
            className="public-deceased-player__title"
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              maxWidth: "100%",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#F5F1E8",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              lineHeight: 1.2,
            }}
          >
            {videoTitle}
          </span>
          <div
            className="public-deceased-player__volume"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 2,
              flex: "0 0 auto",
              touchAction: "manipulation",
            }}
          >
            <button
              type="button"
              onClick={() => setDeceasedMuted((m) => !m)}
              aria-label={deceasedMuted || deceasedVolume === 0 ? "음소거 해제" : "음소거"}
              title={deceasedMuted || deceasedVolume === 0 ? "음소거 해제" : "음소거"}
              style={{
                width: 32,
                height: 32,
                border: 0,
                borderRadius: 2,
                background: "rgba(255,255,255,0.08)",
                color: "#F5F1E8",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {deceasedMuted || deceasedVolume === 0
                ? <SpeakerSlash size={16} weight="bold" />
                : <SpeakerHigh size={16} weight="bold" />}
            </button>
            {(fs || panelWidth >= 300) && (
              <input
                type="range"
                className="public-deceased-player__volume-slider"
                min={0}
                max={100}
                step={1}
                value={deceasedMuted ? 0 : deceasedVolume}
                aria-label="음량"
                title={`음량 ${deceasedMuted ? 0 : deceasedVolume}%`}
                onInput={(e) => {
                  const next = clampVolumePercent(e.target.value);
                  setDeceasedVolume(next);
                  if (next > 0) setDeceasedMuted(false);
                }}
                onChange={(e) => {
                  const next = clampVolumePercent(e.target.value);
                  setDeceasedVolume(next);
                  if (next > 0) setDeceasedMuted(false);
                }}
                style={{
                  "--vol": `${deceasedMuted ? 0 : deceasedVolume}%`,
                  width: fs ? 100 : 64,
                  flex: "0 0 auto",
                  touchAction: "manipulation",
                }}
              />
            )}
          </div>
          <button
            type="button"
            onClick={toggleDeceasedFullscreen}
            aria-label={fs ? "전체화면 종료" : "전체화면"}
            title={fs ? "전체화면 종료" : "전체화면"}
            style={{
              width: 32,
              height: 32,
              border: 0,
              borderRadius: 2,
              background: fs ? "rgba(199,166,91,0.28)" : "rgba(255,255,255,0.08)",
              color: "#F5F1E8",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "0 0 auto",
            }}
          >
            {fs ? <CornersIn size={17} weight="bold" /> : <CornersOut size={17} weight="bold" />}
          </button>
          <button
            type="button"
            className="public-deceased-player__close"
            onClick={stopHeroDeceasedVideo}
            aria-label="영상 닫기"
            style={{
              width: 32,
              height: 32,
              border: 0,
              borderRadius: 2,
              background: "rgba(255,255,255,0.08)",
              color: "#F5F1E8",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flex: "0 0 auto",
            }}
          >
            <X size={17} weight="bold" />
          </button>
        </div>
        <div
          className="public-deceased-player__media"
          style={{
            position: "relative",
            width: "100%",
            flex: fs ? "1 1 auto" : undefined,
            minHeight: fs ? 0 : undefined,
            aspectRatio: fs ? "auto" : "16 / 9",
            background: "#000",
            pointerEvents: mediaBlocked ? "none" : "auto",
          }}
        >
          {ytId ? (
            <DeceasedYoutubeEmbed
              videoId={ytId}
              title={videoTitle}
              mediaBlocked={mediaBlocked}
              volume={deceasedVolume}
              muted={deceasedMuted}
            />
          ) : (
            <video
              ref={heroDeceasedVideoRef}
              src={mediaSrc}
              controls
              playsInline
              autoPlay
              preload="auto"
              aria-label={videoTitle}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                background: "#000",
                pointerEvents: mediaBlocked ? "none" : "auto",
              }}
            />
          )}
        </div>
        {!fs && (
          <>
            {["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((edge) => (
              <div
                key={edge}
                role="separator"
                aria-orientation={edge === "n" || edge === "s" ? "horizontal" : "vertical"}
                aria-label={`영상 크기 조절 (${edge})`}
                title="드래그하여 크기 조절"
                onPointerDown={(ev) => onDeceasedPanelResizePointerDown(ev, edge)}
                style={{
                  position: "absolute",
                  margin: 0,
                  padding: 0,
                  border: 0,
                  zIndex: 5,
                  pointerEvents: "auto",
                  touchAction: "none",
                  ...getDeceasedResizeHandleStyle(edge),
                }}
              >
                {edge === "se" ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    aria-hidden
                    style={{ display: "block", margin: "0 6px 6px 0", opacity: 0.9 }}
                  >
                    <path d="M9.5 1.5 L1.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M10.5 5 L5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M10.5 8.5 L8.5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                ) : null}
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  const renderDeceasedAudioPlayer = () => {
    if (!approvedDeceasedAudio) return null;
    const mediaSrc = resolveDeceasedMediaSrc(approvedDeceasedAudio.file_url);
    if (!mediaSrc) return null;
    const audioTitle = friendlyDeceasedVideoTitle(approvedDeceasedAudio, deceased);
    const panelWidth = deceasedAudioInHeroBox?.width || getDefaultAudioPanelWidth(
      heroRef.current?.getBoundingClientRect()?.width,
    );
    return (
      <div
        ref={deceasedAudioPlayerRef}
        className="public-deceased-audio-player is-in-hero"
        data-hero-interactive
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          left: deceasedAudioInHeroBox.left,
          top: deceasedAudioInHeroBox.top,
          width: panelWidth,
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(180deg, #141820 0%, #0b0d12 100%)",
          borderRadius: 2,
          overflow: "hidden",
          border: "1px solid rgba(199,166,91,0.35)",
          boxShadow: "0 16px 40px rgba(0,0,0,0.48), 0 0 0 1px rgba(255,255,255,0.04) inset",
          pointerEvents: deceasedAudioPanelOpacity > 0.05 ? "auto" : "none",
          zIndex: 100111,
          userSelect: "none",
          touchAction: "none",
          opacity: deceasedAudioPanelOpacity,
          transition: prefersReduced ? "none" : `opacity ${DECEASED_FADE_MS}ms ease`,
          willChange: "opacity",
        }}
      >
        <div
          className="public-deceased-audio-player__bar"
          onPointerDown={onDeceasedAudioPanelBarPointerDown}
          title="밀어 이동"
          style={{
            display: "flex",
            flexDirection: "row",
            flexWrap: "nowrap",
            alignItems: "center",
            gap: 8,
            height: 44,
            minHeight: 44,
            padding: "0 8px 0 10px",
            boxSizing: "border-box",
            background: "linear-gradient(180deg, rgba(31,53,86,0.96) 0%, rgba(14,18,28,0.96) 100%)",
            borderBottom: "1px solid rgba(199,166,91,0.28)",
            cursor: deceasedAudioDragging ? "grabbing" : "grab",
            touchAction: "none",
            flexShrink: 0,
          }}
        >
          <span
            aria-hidden
            style={{
              width: 28,
              height: 28,
              borderRadius: 2,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(199,166,91,0.18)",
              border: "1px solid rgba(199,166,91,0.4)",
              color: "#C7A65B",
              flex: "0 0 auto",
            }}
          >
            <MusicNotes size={15} weight="fill" />
          </span>
          <span
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#F5F1E8",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {audioTitle}
          </span>
          <button
            type="button"
            onClick={() => setDeceasedAudioMuted((m) => !m)}
            aria-label={deceasedAudioMuted || deceasedAudioVolume === 0 ? "음소거 해제" : "음소거"}
            style={{
              width: 32, height: 32, border: 0, borderRadius: 2,
              background: "rgba(255,255,255,0.08)", color: "#F5F1E8", cursor: "pointer",
              display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}
          >
            {deceasedAudioMuted || deceasedAudioVolume === 0
              ? <SpeakerSlash size={16} weight="bold" />
              : <SpeakerHigh size={16} weight="bold" />}
          </button>
          <button
            type="button"
            onClick={stopHeroDeceasedAudio}
            aria-label="음성 닫기"
            style={{
              width: 32, height: 32, border: 0, borderRadius: 2,
              background: "rgba(255,255,255,0.08)", color: "#F5F1E8", cursor: "pointer",
              display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}
          >
            <X size={17} weight="bold" />
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px 14px",
            background: "linear-gradient(180deg, #1a2030 0%, #0b0d12 100%)",
            pointerEvents: deceasedAudioDragging ? "none" : "auto",
          }}
        >
          <audio
            ref={heroDeceasedAudioRef}
            src={mediaSrc}
            controls
            autoPlay
            preload="auto"
            aria-label={audioTitle}
            style={{ flex: "1 1 auto", width: "100%", minWidth: 0, height: 36 }}
          />
        </div>
      </div>
    );
  };

  /* ── 메인 렌더 ── */
  return (
    <div
      className={`public-memorial-root public-theme--${appliedTemplate}${heroIsOverlay ? " is-hero-interacting" : ""}`}
      data-template={appliedTemplate}
      style={{
        ...themeVars,
        background: theme.pageBg,
        fontFamily: T.font,
        fontSize: 14,
        color: theme.ink,
        letterSpacing: "-0.011em",
        minHeight: "100vh",
        overflowX: "clip",
        overflowY: heroIsOverlay ? "hidden" : "visible",
        overscrollBehavior: heroIsOverlay ? "none" : undefined,
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        position: "relative",
      }}
    >

      {/* ── Sticky 글래스 헤더 ── */}
      <header className="public-memorial-header" style={{
        position: "fixed", top: 0, left: 0,
        right: "var(--hero-scrollbar-comp, 0px)",
        zIndex: 30,
        background: "rgba(250,248,245,0.90)",
        backdropFilter: "blur(20px) saturate(140%)",
        WebkitBackdropFilter: "blur(20px) saturate(140%)",
        borderBottom: `1px solid ${theme.cardBorder}`,
        padding: "0 24px", height: 56,
        display: "flex", justifyContent: "space-between", alignItems: "center",
        flexWrap: "nowrap", boxSizing: "border-box", gap: 8,
      }}>

        {/* 좌측: 로고 */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flexShrink: 1 }}>
          <div style={{ width: 32, height: 32, borderRadius: 2, background: theme.navy, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <span style={{ color: theme.accent, fontSize: 16, fontWeight: 800 }}>E</span>
          </div>
          <span className="public-memorial-brand" style={{ color: theme.accent, fontSize: 15, fontWeight: 600, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>영원한 기억 속으로</span>
        </div>

        {/* 우측 끝: 액션 + 뒤로 + 홈 */}
        <div className="public-memorial-actions" style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0, overflowX: "auto", scrollbarWidth: "none" }}>
          {/* BGM 컨트롤 */}
          {bgmUrl && (
            <>
              <button type="button" onClick={toggleBgm}
                style={{
                  padding: "8px 12px", background: "transparent",
                  border: `1px solid ${T.ink200}`, borderRadius: T.rSm,
                  fontSize: 12, color: T.navy700, cursor: "pointer",
                  display: "flex", alignItems: "center", gap: 5, fontFamily: T.font,
                }}>
                {bgmPlaying ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}<span className="public-action-label"> BGM</span>
              </button>
              <button type="button" onClick={toggleMute}
                style={{
                  padding: "8px 10px", background: "transparent",
                  border: `1px solid ${T.ink200}`, borderRadius: T.rSm,
                  color: T.ink500, cursor: "pointer",
                  display: "flex", alignItems: "center",
                }}>
                {bgmMuted
                  ? <SpeakerSlash size={16} weight="light" />
                  : <SpeakerHigh  size={16} weight="light" />
                }
              </button>
            </>
          )}
          {approvedDeceasedVideo && (
            <button
              type="button"
              onClick={toggleHeroDeceasedVideo}
              aria-pressed={heroDeceasedActive}
              title={heroDeceasedActive ? "고인 영상 닫기" : "고인 영상 보기"}
              style={{
                padding: "8px 12px", background: heroDeceasedActive ? T.navy700 : "transparent",
                border: `1px solid ${heroDeceasedActive ? T.navy700 : T.ink200}`, borderRadius: T.rSm,
                fontSize: 12, color: heroDeceasedActive ? "#F5F1E8" : T.navy700, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5, fontFamily: T.font,
              }}
            >
              <VideoCamera size={14} weight={heroDeceasedActive ? "fill" : "regular"} />
              <span className="public-action-label">{heroDeceasedActive ? "영상 닫기" : "영상"}</span>
            </button>
          )}
          {approvedDeceasedAudio && (
            <button
              type="button"
              onClick={toggleHeroDeceasedAudio}
              aria-pressed={heroDeceasedAudioActive}
              title={heroDeceasedAudioActive ? "고인 음성 닫기" : "고인 음성 듣기"}
              style={{
                padding: "8px 12px", background: heroDeceasedAudioActive ? T.navy700 : "transparent",
                border: `1px solid ${heroDeceasedAudioActive ? T.navy700 : T.ink200}`, borderRadius: T.rSm,
                fontSize: 12, color: heroDeceasedAudioActive ? "#F5F1E8" : T.navy700, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5, fontFamily: T.font,
              }}
            >
              <MusicNotes size={14} weight={heroDeceasedAudioActive ? "fill" : "regular"} />
              <span className="public-action-label">{heroDeceasedAudioActive ? "음성 닫기" : "음성"}</span>
            </button>
          )}
          <button type="button" onClick={handleCopyShareUrl}
            style={{
              padding: "9px 12px", background: "transparent",
              border: `1px solid ${T.navy100}`, borderRadius: T.rSm,
              fontFamily: T.font, fontSize: 13, fontWeight: 500, color: T.navy700, cursor: "pointer",
              display: "flex", alignItems: "center", gap: 5,
              whiteSpace: "nowrap", flexShrink: 0,
            }}>
            <ShareNetwork size={15} weight="light" /><span className="public-action-label">공유</span>
          </button>
          {funeralNotice && (
            <a
              href={`/memorial/${id}/notice`}
              style={{
                padding: "9px 16px", background: "transparent",
                border: `1px solid ${T.navy100}`, borderRadius: T.rSm,
                fontFamily: T.font, fontSize: 13, fontWeight: 500, color: T.navy700,
                textDecoration: "none", display: "flex", alignItems: "center", gap: 5,
              }}
            >
              부고장
            </a>
          )}
          <button type="button"
            onClick={() => openMemorialPanel("tribute")}
            style={{
              padding: "9px 12px", background: "transparent",
              border: `1px solid ${T.navy100}`, borderRadius: T.rSm,
              fontFamily: T.font, fontSize: 13, fontWeight: 500, color: T.navy700, cursor: "pointer",
              display: "flex", alignItems: "center", gap: 5,
              whiteSpace: "nowrap", flexShrink: 0,
            }}>
            <Flame size={15} weight="light" /><span className="public-action-label">헌화</span>
          </button>
          <button type="button" className="public-action-primary"
            onClick={() => openMemorialPanel("message")}
            style={{
              padding: "9px 14px",
              background: T.gold600, border: "none",
              borderRadius: T.rSm,
              fontFamily: T.font, fontSize: 13, fontWeight: 600, color: "#fff", cursor: "pointer",
              display: "flex", alignItems: "center", gap: 5,
              boxShadow: "var(--eruso-shadow-gold)",
              whiteSpace: "nowrap", flexShrink: 0,
            }}>
            <PencilLine size={15} weight="light" /><span className="public-action-label">메시지</span>
          </button>
          <div style={{ width: 1, height: 20, background: "rgba(31,53,86,0.15)", margin: "0 2px" }} />
          <button type="button" onClick={handleNavBack} className="public-nav-chip" style={NAV_CARD}>
            <ArrowLeft size={16} weight="regular" /><span className="public-action-label">뒤로</span>
          </button>
          <button type="button" onClick={() => setGoingHome(true)} disabled={goingHome} className="public-nav-chip" style={NAV_CARD}>
            <House size={16} weight="regular" /><span className="public-action-label">홈</span>
          </button>
        </div>
      </header>

      {goingHome && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed", inset: 0, zIndex: 99999,
            background: "rgba(26, 22, 19, 0.72)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 24,
          }}
        >
          <div style={{
            background: "#FBF7ED",
            border: "1px solid rgba(26,22,19,0.12)",
            borderRadius: 2,
            padding: "36px 40px",
            maxWidth: 420,
            width: "100%",
            textAlign: "center",
            boxShadow: "0 24px 60px rgba(0,0,0,0.28)",
          }}>
            <p style={{
              margin: "0 0 10px",
              fontSize: 12, fontWeight: 700, letterSpacing: "0.16em",
              color: "#A83232", textTransform: "uppercase",
            }}>ERUSO</p>
            <p style={{
              margin: 0,
              fontSize: 18, fontWeight: 700, lineHeight: 1.55,
              color: "#1A1613",
              fontFamily: "'Noto Serif KR', 'Pretendard', sans-serif",
            }}>
              이루소 온라인 추모서비스 화면으로 이동합니다
            </p>
            <p style={{ margin: "16px 0 0", fontSize: 13, color: "#5C554E" }}>
              {homeCountdown > 0
                ? `${homeCountdown}초 후 ${getHomeDestinationLabel()} 화면으로 이동합니다`
                : "이동 중…"}
            </p>
          </div>
        </div>
      )}

      {/* 브라우저 자동재생 차단 시 — 고령 사용자용 큰 안내 */}
      {bgmUrl && bgmAwaitingTap && !bgmPlaying && !goingHome && !heroMorphing && (
        <button
          type="button"
          onClick={() => playBgmBuffer(0)}
          style={{
            position: "fixed",
            left: 16,
            right: 16,
            bottom: "max(20px, env(safe-area-inset-bottom))",
            zIndex: 99980,
            padding: "18px 22px",
            border: "none",
            borderRadius: 2,
            background: "linear-gradient(135deg, #1F3556 0%, #304D73 100%)",
            color: "#F5F1E8",
            fontSize: 18,
            fontWeight: 700,
            lineHeight: 1.45,
            fontFamily: T.font,
            boxShadow: "0 12px 32px rgba(31,53,86,0.35)",
            cursor: "pointer",
            textAlign: "center",
            wordBreak: "keep-all",
          }}
        >
          화면을 한 번 눌러 주세요
          <span style={{ display: "block", marginTop: 6, fontSize: 15, fontWeight: 500, opacity: 0.9 }}>
            추모 음악이 바로 나옵니다
          </span>
        </button>
      )}

      {/* fixed 헤더 오프셋 */}
      <div style={{ height: 56 }} />

      {/* ── 히어로 슬롯: 높이는 항상 고정 → 아래 섹션이 밀리지 않음 ── */}
      <div
        ref={heroSlotRef}
        className="public-hero-slot"
        style={{
          position: "relative",
          height: collapsedHeroH,
          flexShrink: 0,
          zIndex: heroIsOverlay ? 99990 : 1,
          background: theme.navy,
        }}
      >

      <section
        ref={heroRef}
        role="button"
        aria-expanded={heroExpanded}
        aria-label={heroExpanded ? "추모 화면 접기" : "밀어 올려 전체화면으로 펼치기"}
        tabIndex={0}
        className={`public-memorial-hero${heroExpanded ? " is-expanded" : ""}${heroDragging ? " is-dragging" : ""}${heroMorphing ? " is-morphing" : ""}${(heroDeceasedActive && !deceasedPanelFullscreen) || heroDeceasedAudioActive ? " is-deceased-playing" : ""}`}
        data-template={appliedTemplate}
        data-hero-grid
        data-deceased-layout={
          ((heroDeceasedActive && !deceasedPanelFullscreen) || heroDeceasedAudioActive) ? "in-hero" : "off"
        }
        onPointerDown={onHeroPointerDown}
        onPointerMove={onHeroPointerMove}
        onPointerUp={onHeroPointerUp}
        onPointerCancel={onHeroPointerCancel}
        onKeyDown={e => {
          /* 입력·패널 안 Enter/Space는 히어로 접기/펼치기로 쓰지 않음 */
          const inEditable = e.target?.closest?.(
            "input, textarea, select, button, a, label, .public-hero-action-panel, .public-guestbook-form, [data-hero-interactive], [contenteditable='true']",
          );
          if (e.key === "Escape" && heroExpanded) {
            e.preventDefault();
            if (heroPanelTab) setHeroPanelTab(null);
            else if (!heroPanelMinimized) setHeroPanelMinimized(true);
            else collapseHero();
            return;
          }
          if (inEditable) return;
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleHero(); }
        }}
        style={{
          position: heroIsOverlay ? "fixed" : "absolute",
          left: 0,
          right: heroIsOverlay ? "var(--hero-scrollbar-comp, 0px)" : 0,
          width: heroIsOverlay ? "auto" : "100%",
          /* 펼침/접기: CSS 변수 보간 — 마스크·프레임 setState 없이 연속 모핑 */
          ...(heroCssAnim
            ? {
                top: "var(--hero-anim-top)",
                height: "var(--hero-anim-height)",
                minHeight: "var(--hero-anim-height)",
                maxHeight: "var(--hero-anim-height)",
              }
            : {
                top: heroIsOverlay ? heroTop : 0,
                height: heroIsOverlay ? heroHeightCss : "100%",
                minHeight: heroGeom
                  ? heroGeom.height
                  : (heroExpanded ? (typeof window !== "undefined" ? window.innerHeight : "100dvh") : undefined),
                maxHeight: heroGeom
                  ? heroGeom.height
                  : (heroExpanded ? (typeof window !== "undefined" ? window.innerHeight : "100dvh") : undefined),
              }),
          zIndex: heroIsOverlay ? 99990 : 2,
          transition: (heroCssAnim || heroNoTransition || heroDragging) ? "none" : heroTransition,
          willChange: heroCssAnim || heroMorphing ? "top, height" : undefined,
          background: "transparent",
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          gap: heroExpanded ? "clamp(8px, 1.5vh, 16px)" : "clamp(32px, 5vw, 80px)",
          alignItems: heroExpanded ? "center" : "center",
          alignContent: heroExpanded ? "center" : "center",
          overflowX: "hidden",
          overflowY: "hidden",
          isolation: "isolate",
          paddingLeft: heroExpanded ? "clamp(16px, 3vw, 40px)" : "clamp(40px, 7vw, 80px)",
          paddingRight: heroExpanded ? "clamp(16px, 3vw, 40px)" : "clamp(40px, 7vw, 80px)",
          paddingTop: heroExpanded
            ? (heroPanelMinimized
              ? "max(56px, calc(env(safe-area-inset-top) + 48px))"
              : "max(12px, env(safe-area-inset-top))")
            : 0,
          paddingBottom: heroExpanded
            ? "max(24px, calc(env(safe-area-inset-bottom) + 16px))"
            : 0,
          color: "#F5F1E8",
          cursor: heroDragging ? "grabbing" : "grab",
          userSelect: "none",
          touchAction: heroExpanded ? "none" : "none",
          WebkitUserSelect: "none",
          boxSizing: "border-box",
        }}
      >
        {/* 템플릿 배경 — 액자는 CSS plane, 그 외는 contain 배경 */}
        {!hasVideo && isFramePortrait ? (
          <PublicHeroFrameStage
            heroImage={heroImage}
            theme={theme}
            imageAspect={portraitFit.imageAspect}
            slot={portraitFit.slot}
            portraitImage={portraitImage}
            portraitAlt={deceased ? `故 ${deceased}` : "고인 사진"}
            portraitCovering={portraitCovering}
            portraitPos={portraitPos}
            portraitSize={portraitSize}
            portraitDragging={portraitDragging}
            portraitResizing={portraitResizing}
            onPortraitPointerDown={onPortraitPointerDown}
            onPortraitClick={onPortraitClick}
            onPortraitResizePointerDown={onPortraitResizePointerDown}
          />
        ) : null}
        {!hasVideo && !isFramePortrait ? (
          <PublicHeroBackground
            heroImage={heroImage}
            theme={theme}
          />
        ) : null}
        {/* 배경영상 레이어 (bg_video_status=ready + Save-Data OFF) */}
        {hasVideo && (
          <>
            {/* 포스터는 항상 유지 — 루프/버퍼링 시 검정 깜빡임 방지 */}
            <img
              src={bgPosterImage || heroImage}
              alt=""
              aria-hidden
              style={{
                position: "absolute", inset: 0,
                width: "100%", height: "100%",
                objectFit: "cover",
                zIndex: 0,
                pointerEvents: "none",
              }}
            />
            <video
              key={bgVideoSrc}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              poster={bgPosterImage || heroImage}
              src={bgVideoSrc}
              aria-hidden="true"
              onLoadStart={() => setBgVideoLoaded(false)}
              onLoadedData={() => setBgVideoLoaded(true)}
              onCanPlay={() => setBgVideoLoaded(true)}
              style={{
                position: "absolute", inset: 0,
                width: "100%", height: "100%",
                objectFit: "cover",
                zIndex: 1,
                opacity: bgVideoLoaded ? 1 : 0,
                transition: "opacity 0.45s ease-out",
                backgroundColor: "transparent",
              }}
            />
          </>
        )}
        {/* 그라디언트 오버레이 + 은은한 촛불 입자 (배경 틴트 없음 → 이미지 선명) */}
        <div style={{
          position: "absolute", inset: 0,
          background: [
            templateHeroOverlay,
            `radial-gradient(ellipse 40% 60% at 28% 45%, ${theme.heroParticles}, transparent 60%)`,
            `radial-gradient(circle 2px at 14% 22%, ${theme.heroParticles}, transparent)`,
            `radial-gradient(circle 2px at 21% 66%, ${theme.heroParticles}, transparent)`,
            `radial-gradient(circle 1.5px at 44% 32%, rgba(255,240,200,0.35), transparent)`,
            `radial-gradient(circle 2px at 54% 76%, ${theme.heroParticles}, transparent)`,
            `radial-gradient(circle 1.5px at 67% 24%, ${theme.heroParticles}, transparent)`,
          ].join(", "),
          pointerEvents: "none",
          zIndex: 0,
          opacity: 1,
        }} />
        {/* ── 텍스트 컬럼 (좌측) ── */}
        <div
          className={`public-hero-copy${portraitCovering ? " is-portrait-covering" : ""}`}
          style={{
            position: "relative",
            zIndex: portraitCovering ? 5 : 2,
            minWidth: 0,
            width: heroExpanded
              ? (portraitCovering ? "min(42%, 360px)" : "min(48%, 520px)")
              : undefined,
            maxWidth: heroExpanded
              ? (portraitCovering ? "min(42%, 360px)" : "min(48%, 520px)")
              : (portraitImage ? "min(520px, 48%)" : "720px"),
            padding: heroExpanded ? "8px 0 4px" : "48px 0",
            pointerEvents: "none",
            boxSizing: "border-box",
          }}
        >
          <div style={{
            fontSize: 11, fontWeight: 500, letterSpacing: "0.22em",
            textTransform: "uppercase", color: "var(--eruso-gold-600)", marginBottom: heroExpanded ? 8 : 14,
            textShadow: "0 1px 8px rgba(0,0,0,0.55), 0 0 2px rgba(0,0,0,0.4)",
          }}>in loving memory</div>

          <h1 style={{
            fontSize: heroExpanded ? "clamp(22px, 4.2vh, 48px)" : "clamp(28px, 5.5vw, 64px)",
            fontWeight: 700,
            color: "#F5F1E8", margin: heroExpanded ? "0 0 8px" : "0 0 14px",
            letterSpacing: "-0.024em", lineHeight: 1.25,
            wordBreak: "keep-all",
            overflowWrap: "break-word",
            whiteSpace: "normal",
            textShadow: "0 2px 14px rgba(0,0,0,0.65), 0 1px 3px rgba(0,0,0,0.45)",
          }}>
            <span style={{
              fontSize: "0.72em", fontWeight: 500,
              color: "rgba(245,241,232,0.85)", marginRight: "0.15em",
            }}>故</span>{deceased} 님
          </h1>

          <div style={{
            height: 1, width: 80,
            background: "linear-gradient(90deg, transparent, var(--eruso-gold-600), transparent)",
            marginBottom: heroExpanded ? 10 : 18,
          }} />

          <p className="public-hero-motto" style={{
            fontSize: heroExpanded ? "clamp(13px, 1.8vh, 16px)" : 17,
            lineHeight: 1.65,
            color: "rgba(245,241,232,0.88)",
            width: "100%",
            maxWidth: "100%",
            margin: 0,
            letterSpacing: "-0.011em",
            /* 의도된 줄바꿈 유지 + 긴 문장 자동 줄바꿈 */
            whiteSpace: "pre-wrap",
            wordBreak: "keep-all",
            overflowWrap: "anywhere",
            textAlign: "left",
            boxSizing: "border-box",
            textShadow: "0 1px 10px rgba(0,0,0,0.6), 0 0 2px rgba(0,0,0,0.35)",
            ...(heroExpanded ? {
              display: "block",
              maxHeight: portraitCovering ? "min(42vh, 280px)" : "min(28vh, 220px)",
              overflowY: "auto",
              overflowX: "hidden",
              WebkitOverflowScrolling: "touch",
              paddingRight: 4,
            } : {}),
          }}>
            {heroDescription || dateLine}
          </p>
          {heroDescription && dateLine && !heroExpanded ? (
            <p style={{
              marginTop: 10, fontSize: 13, lineHeight: 1.5,
              color: "rgba(245,241,232,0.72)",
              letterSpacing: "-0.01em", textAlign: "left",
              whiteSpace: "pre-wrap",
              wordBreak: "keep-all",
              overflowWrap: "anywhere",
            }}>
              {dateLine}
            </p>
          ) : null}
        </div>

        {/* 초상화: 액자형은 plane 내부, 풍경형은 기존 absolute · Step5 독립 드래그 */}
        {portraitImage && !isFramePortrait ? (
          <div
            role="button"
            tabIndex={0}
            data-hero-portrait
            data-template={appliedTemplate}
            data-portrait-mode="scene"
            data-hero-interactive
            className={`public-template-portrait${portraitCovering ? " is-covering" : " is-nested"}${
              !portraitCovering && portraitPos ? " is-free-pos" : ""
            }${!portraitCovering && portraitSize?.width ? " is-free-size" : ""}${
              portraitDragging || portraitResizing ? " is-dragging" : ""
            }`}
            style={
              !portraitCovering && (portraitPos || portraitSize?.width)
                ? {
                    ...(portraitPos
                      ? {
                          "--portrait-left": `${portraitPos.left}%`,
                          "--portrait-top": `${portraitPos.top}%`,
                        }
                      : null),
                    ...(portraitSize?.width
                      ? { "--portrait-w": `${portraitSize.width}px` }
                      : null),
                  }
                : undefined
            }
            aria-pressed={portraitCovering}
            aria-label={
              portraitCovering
                ? "사진 원래 크기로"
                : "사진을 크게 보기 · 드래그로 이동 · 두 손가락으로 확대·축소 · 가장자리로 크기"
            }
            title={
              portraitCovering
                ? "다시 클릭하면 원래 위치로"
                : "클릭=크게 · 드래그=이동 · 핀치=크기 · 가장자리=크기"
            }
            onClick={onPortraitClick}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPortraitClick?.(e);
              }
            }}
            onPointerDown={onPortraitPointerDown}
          >
            <img src={portraitImage} alt={deceased ? `故 ${deceased}` : "고인"} draggable={false} />
            {!portraitCovering ? (
              <PortraitResizeHandles onPointerDown={onPortraitResizePointerDown} />
            ) : null}
          </div>
        ) : null}

        {/* 고인 영상·음성 진입 — 접힌 히어로에서만 (펼침 시 하단 버튼 행 사용) */}
        <div
          className="public-deceased-hero-cta-stack"
          style={{
            position: "absolute",
            zIndex: 8,
            right: "clamp(12px, 3vw, 28px)",
            bottom: "clamp(48px, 10vh, 88px)",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: 8,
            pointerEvents: "none",
          }}
        >
          {approvedDeceasedVideo && !heroDeceasedActive && !heroExpanded && (
            <button
              type="button"
              data-hero-interactive
              className="public-deceased-hero-cta"
              style={{ position: "relative", right: "auto", bottom: "auto", pointerEvents: "auto" }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                startHeroDeceasedVideo();
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <VideoCamera size={16} weight="fill" />
              고인 영상 보기
            </button>
          )}
          {approvedDeceasedAudio && !heroDeceasedAudioActive && !heroExpanded && (
            <button
              type="button"
              data-hero-interactive
              className="public-deceased-hero-cta"
              style={{ position: "relative", right: "auto", bottom: "auto", pointerEvents: "auto" }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                startHeroDeceasedAudio();
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <MusicNotes size={16} weight="fill" />
              고인 음성 듣기
            </button>
          )}
        </div>

        {/* B: 고인 영상·음성은 body 포털 (아래) */}

        {/* 전체화면: 상단 메시지·헌화·고인영상·고인음성 */}
        {heroExpanded && !heroDragging && !heroCssAnim && heroPanelMinimized && (
          <div
            data-hero-interactive
            style={{
              position: "absolute",
              top: "max(10px, env(safe-area-inset-top))",
              left: 12,
              right: 12,
              zIndex: 22,
              display: "flex",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 8,
              pointerEvents: "auto",
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setHeroPanelMinimized(false);
                setHeroPanelTab("message");
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                minHeight: 40,
                padding: "8px 14px",
                borderRadius: 2,
                border: "none",
                background: "linear-gradient(135deg, #C7A65B 0%, #D4B56E 100%)",
                color: "#1A1613",
                fontFamily: T.font,
                fontSize: 13,
                fontWeight: 800,
                cursor: "pointer",
                boxShadow: "0 8px 20px rgba(0,0,0,0.28)",
              }}
            >
              <PencilLine size={16} weight="bold" />
              메시지
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setHeroPanelMinimized(false);
                setHeroPanelTab("tribute");
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                minHeight: 40,
                padding: "8px 14px",
                borderRadius: 2,
                border: "1px solid rgba(255,255,255,0.28)",
                background: "rgba(8,10,16,0.72)",
                color: "#F5F1E8",
                fontFamily: T.font,
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
              }}
            >
              <Flame size={16} weight="regular" color={T.gold600} />
              헌화
            </button>
            {approvedDeceasedVideo && (
              <button
                type="button"
                aria-pressed={heroDeceasedActive}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleHeroDeceasedVideo();
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  minHeight: 40,
                  padding: "8px 14px",
                  borderRadius: 2,
                  border: heroDeceasedActive
                    ? "1px solid rgba(199,166,91,0.7)"
                    : "1px solid rgba(255,255,255,0.28)",
                  background: heroDeceasedActive
                    ? "rgba(199,166,91,0.28)"
                    : "rgba(8,10,16,0.72)",
                  color: "#F5F1E8",
                  fontFamily: T.font,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  backdropFilter: "blur(12px)",
                  WebkitBackdropFilter: "blur(12px)",
                }}
              >
                <VideoCamera size={16} weight={heroDeceasedActive ? "fill" : "regular"} />
                {heroDeceasedActive ? "영상 닫기" : "고인영상"}
              </button>
            )}
            {approvedDeceasedAudio && (
              <button
                type="button"
                aria-pressed={heroDeceasedAudioActive}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleHeroDeceasedAudio();
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  minHeight: 40,
                  padding: "8px 14px",
                  borderRadius: 2,
                  border: heroDeceasedAudioActive
                    ? "1px solid rgba(199,166,91,0.7)"
                    : "1px solid rgba(255,255,255,0.28)",
                  background: heroDeceasedAudioActive
                    ? "rgba(199,166,91,0.28)"
                    : "rgba(8,10,16,0.72)",
                  color: "#F5F1E8",
                  fontFamily: T.font,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  backdropFilter: "blur(12px)",
                  WebkitBackdropFilter: "blur(12px)",
                }}
              >
                <MusicNotes size={16} weight={heroDeceasedAudioActive ? "fill" : "regular"} />
                {heroDeceasedAudioActive ? "음성 닫기" : "고인음성"}
              </button>
            )}
          </div>
        )}

        {/* ── 안내 (펼침: 아래로 밀기 / 접기: 클릭만 — 위로 밀기 접기는 추후) ── */}
        {!heroPanelTab && (
        <div style={{
          position: "absolute",
          bottom: heroExpanded ? 14 : 14,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 4,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 4,
          opacity: 0.8,
          pointerEvents: "none",
        }}>
          <div style={{
            width: 36, height: 4, borderRadius: 2,
            background: "rgba(255,255,255,0.65)",
          }} />
          <span style={{
            fontSize: 11, color: "rgba(255,255,255,0.88)",
            fontFamily: T.font, letterSpacing: "0.04em",
            whiteSpace: "nowrap",
            textShadow: "0 1px 8px rgba(0,0,0,0.55)",
          }}>
            {heroExpanded ? "클릭하여 접기" : "클릭"}
          </span>
        </div>
        )}

        {/* 전체화면: 상단 패널 */}
        {heroExpanded && !heroDragging && !heroCssAnim && !heroPanelMinimized && (
          <HeroMemorialPanel
            openTab={heroPanelTab}
            onSelectTab={setHeroPanelTab}
            onClose={() => setHeroPanelTab(null)}
            minimized={false}
            onMinimize={() => {
              setHeroPanelTab(null);
              setHeroPanelMinimized(true);
            }}
            onExpand={() => setHeroPanelMinimized(false)}
            roomId={room.id}
            tributeCounts={tributeCounts}
            onTributeCountsChange={setTributeCounts}
            guestbookMessages={guestbookMessages}
            onGuestbookMessagesChange={handleGuestbookMessagesChange}
            accentColor={theme.accent}
            inkColor="rgba(245,241,232,0.82)"
            showDeceasedVideo={!!approvedDeceasedVideo}
            showDeceasedAudio={!!approvedDeceasedAudio}
            deceasedVideoActive={heroDeceasedActive}
            deceasedAudioActive={heroDeceasedAudioActive}
            onDeceasedVideo={toggleHeroDeceasedVideo}
            onDeceasedAudio={toggleHeroDeceasedAudio}
          />
        )}

        <style>{`
          /* 히어로 = 크기 컨테이너 — 모핑 중엔 100dvh 금지(클릭 직후 커짐 방지) */
          .public-memorial-hero[data-hero-grid].is-expanded:not(.is-morphing):not(.is-dragging) {
            overflow: hidden !important;
            overscroll-behavior: none;
            max-height: 100vh;
            max-height: 100dvh;
          }
          .public-memorial-hero[data-hero-grid].is-expanded.is-morphing,
          .public-memorial-hero[data-hero-grid].is-expanded.is-dragging {
            overflow: hidden !important;
            overscroll-behavior: none;
            max-height: none;
          }
          /* 모핑 중: 자식 transition 끄기 — 초상화·패널이 따로 뛰어 발작처럼 보이는 것 방지 */
          .public-memorial-hero.is-morphing .public-template-portrait,
          .public-memorial-hero.is-morphing .public-template-portrait img,
          .public-memorial-hero.is-dragging .public-template-portrait,
          .public-memorial-hero.is-dragging .public-template-portrait img {
            transition: none !important;
          }
          /* 인히어로 재생 중: 패널이 잘리지 않도록 */
          .public-memorial-hero[data-hero-grid].is-deceased-playing {
            overflow: visible !important;
          }
          .public-memorial-hero[data-hero-grid].is-expanded.is-deceased-playing {
            /* 펼침+인히어로: 세로만 뷰포트 제한, 패널 가로 잘림 완화 */
            overflow-x: visible !important;
            overflow-y: hidden !important;
          }
          .public-memorial-hero[data-hero-grid] {
            container-type: size;
            container-name: public-hero;
          }
          .public-memorial-hero .public-hero-copy {
            min-width: 0;
            box-sizing: border-box;
          }
          .public-memorial-hero .public-hero-motto {
            white-space: pre-wrap;
            word-break: keep-all;
            overflow-wrap: anywhere;
            max-width: 100%;
            box-sizing: border-box;
          }
          .public-memorial-hero.is-expanded .public-hero-motto {
            display: block;
            -webkit-line-clamp: unset;
            overflow-x: hidden;
            overflow-y: auto;
          }

          /* 고인 영상 Step1 — 히어로 CTA + body 오버레이(잘림 방지) */
          .public-deceased-hero-cta {
            position: absolute;
            z-index: 8;
            right: clamp(12px, 3vw, 28px);
            bottom: clamp(48px, 10vh, 88px);
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 10px 14px;
            border: 1px solid rgba(255, 255, 255, 0.35);
            border-radius: 2px;
            background: rgba(8, 10, 16, 0.78);
            color: #F5F1E8;
            font-size: 13px;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            pointer-events: auto;
            touch-action: manipulation;
            box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
          }
          .public-deceased-hero-cta:hover {
            background: rgba(8, 10, 16, 0.92);
          }
          .public-deceased-player-overlay {
            position: fixed;
            inset: 0;
            z-index: 100050;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
            background: rgba(0, 0, 0, 0.72);
            box-sizing: border-box;
          }
          .public-deceased-player {
            display: flex;
            flex-direction: column;
            background: #0b0d12;
            border: 1px solid rgba(255, 255, 255, 0.22);
            border-radius: 2px;
            overflow: hidden;
            box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
          }
          .public-deceased-player.is-fullscreen {
            width: 100% !important;
            max-width: none;
            max-height: none;
            height: 100%;
            border-radius: 0;
            border: none;
            box-shadow: none;
          }
          .public-deceased-player.is-in-hero {
            max-width: none;
            max-height: none;
            border-radius: 2px;
            border: 1px solid rgba(199, 166, 91, 0.35);
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.48);
          }
          .public-deceased-player__bar {
            flex: 0 0 48px;
            height: 48px;
            max-height: 48px;
            overflow: hidden;
            display: flex;
            flex-direction: row;
            flex-wrap: nowrap;
            align-items: center;
            gap: 8px;
            padding: 0 8px 0 10px;
            box-sizing: border-box;
            background: linear-gradient(180deg, rgba(31, 53, 86, 0.96) 0%, rgba(14, 18, 28, 0.96) 100%);
            border-bottom: 1px solid rgba(199, 166, 91, 0.28);
          }
          .public-deceased-player__title {
            flex: 1 1 auto;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .public-deceased-player__close {
            flex: 0 0 auto;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 36px;
            height: 36px;
            padding: 0;
            border: 0;
            border-radius: 2px;
            background: rgba(255, 255, 255, 0.1);
            color: #F5F1E8;
            cursor: pointer;
          }
          .public-deceased-player__close:hover {
            background: rgba(255, 255, 255, 0.18);
          }
          .public-deceased-player__volume-slider {
            -webkit-appearance: none;
            appearance: none;
            height: 28px;
            margin: 0;
            /* 썸(14px) 반경만큼 패딩 — 0%/100%에서도 overflow에 안 잘림 */
            padding: 0 7px;
            border: 0;
            background: transparent;
            cursor: pointer;
            vertical-align: middle;
            box-sizing: border-box;
          }
          .public-deceased-player__volume-slider:focus {
            outline: none;
          }
          .public-deceased-player__volume-slider:focus-visible {
            outline: 2px solid rgba(201, 163, 106, 0.7);
            outline-offset: 2px;
            border-radius: 2px;
          }
          .public-deceased-player__volume-slider::-webkit-slider-runnable-track {
            height: 4px;
            border-radius: 2px;
            background: linear-gradient(
              to right,
              #C9A36A 0%,
              #C9A36A var(--vol, 80%),
              rgba(255, 255, 255, 0.22) var(--vol, 80%),
              rgba(255, 255, 255, 0.22) 100%
            );
          }
          .public-deceased-player__volume-slider::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 14px;
            height: 14px;
            margin-top: -5px;
            border-radius: 50%;
            border: 0;
            background: #F5F1E8;
            box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
            /* 썸 중심이 트랙 0%/100%에 오도록 */
            position: relative;
          }
          .public-deceased-player__volume-slider::-moz-range-track {
            height: 4px;
            border-radius: 2px;
            background: rgba(255, 255, 255, 0.22);
          }
          .public-deceased-player__volume-slider::-moz-range-progress {
            height: 4px;
            border-radius: 2px;
            background: #C9A36A;
          }
          .public-deceased-player__volume-slider::-moz-range-thumb {
            width: 14px;
            height: 14px;
            border: 0;
            border-radius: 50%;
            background: #F5F1E8;
            box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
          }
          .public-deceased-player__media {
            position: relative;
            width: 100%;
            aspect-ratio: 16 / 9;
            background: #000;
          }
          .public-deceased-player__media video,
          .public-deceased-player__media iframe {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            border: 0;
            object-fit: contain;
            background: #000;
          }

          /* 액자 템플릿 — CSS contain plane (전체화면 전환에도 슬롯 고정) */
          .public-hero-stage {
            position: absolute;
            inset: 0;
            z-index: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            pointer-events: none;
            container-type: size;
          }
          .public-hero-plane {
            position: relative;
            z-index: 1;
            aspect-ratio: var(--plane-aspect, 0.7467);
            /* 폴백: 높이 기준 contain */
            height: 100%;
            width: auto;
            max-width: 100%;
            max-height: 100%;
            flex-shrink: 0;
            pointer-events: none;
          }
          @supports (width: 1cqw) {
            .public-hero-plane {
              width: min(100cqw, calc(100cqh * var(--plane-aspect, 0.7467)));
              height: auto;
            }
          }
          .public-hero-bg-image--plane {
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            height: 100% !important;
            object-fit: fill !important;
            object-position: center center !important;
            pointer-events: none;
            display: block;
          }
          .public-hero-plane .public-template-portrait {
            pointer-events: auto;
            z-index: 3;
          }
          .public-hero-stage > .public-template-portrait.is-frame-slot {
            pointer-events: auto;
            z-index: 3;
            /* plane contain 박스 기준으로 슬롯 좌표를 stage % 로 환산 */
            --_pw: min(100cqw, calc(100cqh * var(--plane-aspect, 0.7467)));
            --_ph: calc(var(--_pw) / var(--plane-aspect, 0.7467));
            transform: translate(-50%, -50%);
            aspect-ratio: auto;
            border-radius: 0;
            overflow: hidden;
            box-shadow:
              inset 0 0 10px rgba(20, 14, 8, 0.5),
              inset 0 0 0 1px rgba(40, 28, 16, 0.45);
            transition:
              left 0.55s cubic-bezier(0.22, 1, 0.36, 1),
              top 0.55s cubic-bezier(0.22, 1, 0.36, 1),
              width 0.58s cubic-bezier(0.16, 1, 0.3, 1),
              height 0.58s cubic-bezier(0.16, 1, 0.3, 1),
              border-radius 0.45s ease,
              box-shadow 0.45s ease,
              filter 0.35s ease;
            will-change: left, top, width, height;
          }
          .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested {
            left: calc(50% - (var(--_pw) / 2) + var(--_pw) * var(--slot-cx, 50) / 100);
            top: calc(50% - (var(--_ph) / 2) + var(--_ph) * var(--slot-cy, 50) / 100);
            width: calc(var(--_pw) * var(--slot-w, 39) / 100);
            height: calc(var(--_ph) * var(--slot-h, 39) / 100);
            z-index: 3;
          }
          .public-hero-stage > .public-template-portrait.is-frame-slot.is-covering {
            /* 히어로 높이 가득 · 3:4 · 가운데 (cqh 미지원 WebView 대비 % 사용) */
            left: 50%;
            top: 50%;
            height: 100%;
            width: min(92%, calc(100% * 3 / 4));
            max-width: min(92vw, 520px);
            aspect-ratio: auto;
            border-radius: 2px;
            z-index: 6;
            box-shadow:
              0 0 0 1px rgba(245, 241, 232, 0.2),
              0 16px 48px rgba(0, 0, 0, 0.42);
          }
          .public-hero-stage > .public-template-portrait.is-frame-slot.is-covering img {
            object-fit: contain;
            object-position: center center;
            filter: sepia(0.12) contrast(1.04) brightness(0.98) saturate(0.92);
          }

          /* 추모용 커서: 은은한 금빛 촛불 점 — zoom 화살표 대신 */
          .public-template-portrait {
            position: absolute;
            z-index: 3;
            margin: 0;
            padding: 0;
            border: none;
            background: transparent;
            overflow: visible;
            touch-action: none;
            -webkit-tap-highlight-color: transparent;
            cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cdefs%3E%3CradialGradient id='g' cx='50%25' cy='50%25' r='50%25'%3E%3Cstop offset='0%25' stop-color='%23F5E6C8' stop-opacity='0.95'/%3E%3Cstop offset='55%25' stop-color='%23C7A65B' stop-opacity='0.55'/%3E%3Cstop offset='100%25' stop-color='%23C7A65B' stop-opacity='0'/%3E%3C/radialGradient%3E%3C/defs%3E%3Ccircle cx='16' cy='16' r='14' fill='url(%23g)'/%3E%3Ccircle cx='16' cy='16' r='3.2' fill='%23F5F1E8' stroke='%23C7A65B' stroke-width='1.2'/%3E%3C/svg%3E") 16 16, pointer;
            transition:
              width 0.48s cubic-bezier(0.16, 1, 0.3, 1),
              height 0.48s cubic-bezier(0.16, 1, 0.3, 1),
              top 0.48s cubic-bezier(0.16, 1, 0.3, 1),
              left 0.48s cubic-bezier(0.16, 1, 0.3, 1),
              box-shadow 0.4s ease,
              border-radius 0.4s ease,
              filter 0.35s ease;
          }
          /* 전체화면 모핑 중: transition 끄고 슬롯에 즉시 접착 — 붕 뜨는 랙 제거 */
          .public-template-portrait.is-frame-fit.is-slot-tracking {
            transition: none !important;
            will-change: left, top, width, height;
          }
          /* 액자 확대/복귀: stage 직속 슬롯이 모핑 — 기본 transition 유지 */
          .public-template-portrait.is-frame-fit:not(.is-slot-tracking):not(.is-frame-slot) {
            transition:
              width 0.5s cubic-bezier(0.16, 1, 0.3, 1),
              height 0.5s cubic-bezier(0.16, 1, 0.3, 1),
              left 0.42s cubic-bezier(0.22, 1, 0.36, 1),
              top 0.42s cubic-bezier(0.22, 1, 0.36, 1),
              box-shadow 0.4s ease,
              border-radius 0.4s ease;
          }
          .public-template-portrait.is-covering {
            cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cdefs%3E%3CradialGradient id='g' cx='50%25' cy='50%25' r='50%25'%3E%3Cstop offset='0%25' stop-color='%23F5E6C8' stop-opacity='0.7'/%3E%3Cstop offset='60%25' stop-color='%23C7A65B' stop-opacity='0.35'/%3E%3Cstop offset='100%25' stop-color='%23C7A65B' stop-opacity='0'/%3E%3C/radialGradient%3E%3C/defs%3E%3Ccircle cx='16' cy='16' r='14' fill='url(%23g)'/%3E%3Ccircle cx='16' cy='16' r='7' fill='none' stroke='%23F5F1E8' stroke-width='1.4' opacity='0.9'/%3E%3C/svg%3E") 16 16, pointer;
          }
          .public-template-portrait::before {
            content: "";
            position: absolute;
            inset: -2px;
            z-index: 1;
            pointer-events: none;
            border-radius: inherit;
            box-shadow: inset 0 0 0 1px rgba(245,241,232,0.12);
          }
          /* 가장자리 페더 — 풍경형(scene)에만. 액자형은 개구부에 맞춰 날카롭게 */
          .public-template-portrait::after {
            content: "";
            position: absolute;
            inset: 0;
            z-index: 2;
            pointer-events: none;
            border-radius: inherit;
            background:
              radial-gradient(ellipse 78% 72% at 50% 42%, transparent 42%, rgba(20,16,12,0.22) 78%, rgba(20,16,12,0.55) 100%);
            mix-blend-mode: multiply;
            opacity: 0.85;
          }
          .public-template-portrait.is-frame-fit::after {
            display: none;
          }
          .public-template-portrait.is-frame-fit::before {
            inset: 0;
            box-shadow:
              inset 0 0 0 1px rgba(28, 18, 10, 0.55),
              inset 0 1px 3px rgba(0,0,0,0.35),
              inset 0 0 12px rgba(20, 14, 8, 0.4);
          }
          .public-template-portrait img {
            width: 100%;
            height: 100%;
            /* contain: 얼굴·전신이 잘리지 않게 (템플릿별 cover 잘림 방지) */
            object-fit: contain;
            object-position: center center;
            display: block;
            pointer-events: none;
            border-radius: inherit;
            background: rgba(12, 10, 8, 0.35);
            /* 기본: 따뜻한 추모톤 */
            filter: sepia(0.18) contrast(1.04) brightness(0.96) saturate(0.88);
          }
          .public-template-portrait.is-frame-fit img {
            object-fit: contain;
            object-position: center center;
            /* 액자 안: 디지털 스티커감 줄이기 */
            filter: sepia(0.22) contrast(1.05) brightness(0.94) saturate(0.82);
          }
          .public-template-portrait.is-nested {
            left: 50%;
            top: 52%;
            width: min(15vw, 128px);
            height: calc(min(15vw, 128px) * 4 / 3);
            aspect-ratio: auto;
            transform: translate(-50%, -50%);
            border-radius: 2px;
            overflow: hidden;
            box-shadow:
              inset 0 0 18px rgba(20, 14, 8, 0.45),
              0 1px 2px rgba(0,0,0,0.18);
          }
          /* Step5: 드래그로 옮긴 영정 — 슬롯/기본 좌표 대신 자유 위치 */
          .public-template-portrait.is-nested.is-free-pos {
            left: var(--portrait-left, 50%) !important;
            top: var(--portrait-top, 52%) !important;
          }
          .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-pos {
            left: var(--portrait-left, 50%) !important;
            top: var(--portrait-top, 52%) !important;
          }
          /* Step5b: 작은 틀 자유 크기 (3:4, 중심 고정) — 핀치/핸들 */
          .public-template-portrait.is-nested.is-free-size {
            width: var(--portrait-w, 128px) !important;
            height: calc(var(--portrait-w, 128px) * 4 / 3) !important;
          }
          .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-size {
            width: var(--portrait-w, 128px) !important;
            height: calc(var(--portrait-w, 128px) * 4 / 3) !important;
          }
          .public-template-portrait.is-nested.is-dragging {
            cursor: grabbing;
            transition: none !important;
          }
          /* 세로 제스처가 페이지 스크롤로 뺏기지 않게 */
          .public-template-portrait.is-nested {
            touch-action: none;
          }
          .public-hero-plane .public-template-portrait.is-nested.is-frame-fit {
            /* legacy: plane 내부 슬롯은 더 이상 쓰지 않음 */
            aspect-ratio: auto;
            border-radius: 0;
            overflow: hidden;
          }
          .public-template-portrait.is-frame-fit:hover {
            filter: none;
          }
          .public-template-portrait.is-nested:hover {
            filter: brightness(1.04);
          }
          .public-template-portrait.is-nested.is-frame-fit:hover {
            filter: none;
          }
          .public-template-portrait.is-covering:not(.is-frame-fit) {
            /* 배너·전체화면: 히어로 세로 꽉 채움 (앱 WebView cqh 미지원 대비) */
            left: 50%;
            top: 50%;
            height: 100%;
            width: min(92%, calc(100% * 3 / 4));
            max-width: min(92vw, 520px);
            aspect-ratio: auto;
            max-height: none;
            transform: translate(-50%, -50%);
            border-radius: 2px;
            overflow: hidden;
            z-index: 6;
            box-shadow:
              0 0 0 1px rgba(245, 241, 232, 0.22),
              0 18px 50px rgba(8, 16, 28, 0.45);
          }
          .public-template-portrait.is-covering:not(.is-frame-fit) img {
            object-fit: contain;
            object-position: center center;
            filter: sepia(0.1) contrast(1.04) brightness(0.98) saturate(0.9);
          }
          .public-template-portrait.is-covering.is-frame-fit {
            border-radius: 2px;
            overflow: hidden;
            z-index: 6;
          }
          .public-template-portrait.is-covering:not(.is-frame-fit)::after {
            opacity: 0.45;
          }
          /* classic — 세피아·금빛 액자 톤에 맞춤 (frame-fit 시 위치는 JS 슬롯) */
          [data-hero-grid][data-template="classic"] .public-template-portrait.is-nested:not(.is-frame-fit) {
            width: min(13.5vw, 118px);
            top: 51%;
            border-radius: 2px;
          }
          [data-hero-grid][data-template="classic"] .public-template-portrait img {
            filter: sepia(0.32) contrast(1.06) brightness(0.94) saturate(0.78);
          }
          [data-hero-grid][data-template="classic"] .public-template-portrait.is-covering:not(.is-frame-fit) {
            height: 100%;
            width: min(92%, calc(100% * 3 / 4));
            max-width: min(92vw, 520px);
          }
          [data-hero-grid][data-template="classic"] .public-template-portrait.is-nested:not(.is-frame-fit)::after {
            background:
              linear-gradient(180deg, rgba(74,55,40,0.15) 0%, transparent 28%, transparent 72%, rgba(42,30,20,0.35) 100%),
              radial-gradient(ellipse 70% 65% at 50% 40%, transparent 40%, rgba(58,42,28,0.35) 100%);
            mix-blend-mode: multiply;
          }
          [data-hero-grid][data-template="lantern"] .public-template-portrait.is-frame-fit img {
            filter: sepia(0.35) contrast(1.04) brightness(0.9) saturate(0.85);
          }
          /* garden — 연녹·수채 톤 */
          [data-hero-grid][data-template="garden"] .public-template-portrait.is-nested {
            width: min(16vw, 140px);
            top: 50%;
            border-radius: 2px;
          }
          [data-hero-grid][data-template="garden"] .public-template-portrait img {
            filter: sepia(0.12) hue-rotate(18deg) contrast(1.02) brightness(1.02) saturate(0.82);
          }
          [data-hero-grid][data-template="garden"] .public-template-portrait.is-covering {
            height: 100%;
            width: min(92%, calc(100% * 3 / 4));
            max-width: min(92vw, 520px);
          }
          [data-hero-grid][data-template="garden"] .public-template-portrait::after {
            background:
              radial-gradient(ellipse 80% 75% at 50% 42%, transparent 45%, rgba(45,70,48,0.28) 100%);
            mix-blend-mode: multiply;
          }
          /* modern — 차분한 쿨톤 */
          [data-hero-grid][data-template="modern"] .public-template-portrait.is-nested {
            width: min(12vw, 110px);
            top: 48%;
            border-radius: 2px;
          }
          [data-hero-grid][data-template="modern"] .public-template-portrait img {
            filter: grayscale(0.22) contrast(1.05) brightness(0.97) saturate(0.7);
          }
          [data-hero-grid][data-template="modern"] .public-template-portrait.is-covering {
            height: 100%;
            width: min(92%, calc(100% * 3 / 4));
            max-width: min(92vw, 520px);
          }
          [data-hero-grid][data-template="modern"] .public-template-portrait::after {
            background:
              linear-gradient(180deg, rgba(15,23,42,0.12) 0%, transparent 30%, transparent 70%, rgba(15,23,42,0.28) 100%);
            mix-blend-mode: multiply;
          }
          @media (max-width: 900px) {
            [data-hero-grid] {
              text-align: center;
              justify-items: center;
              padding-left: 16px !important;
              padding-right: 16px !important;
              gap: 16px !important;
            }
            [data-hero-grid]:not(.is-expanded) {
              padding-top: 28px !important;
              padding-bottom: 52px !important;
            }
            [data-hero-grid].is-expanded {
              padding-top: max(10px, env(safe-area-inset-top)) !important;
              padding-bottom: max(112px, calc(env(safe-area-inset-bottom) + 100px)) !important;
              overflow: hidden !important;
              max-height: 100dvh !important;
              /* 사진 위 · 글 아래 스택 */
              align-content: start !important;
              align-items: center !important;
            }
            [data-hero-grid].is-expanded:has(.public-hero-action-panel.is-open) {
              /* 시트는 오버레이 — 히어로 자체 스크롤/여백 확대 금지 */
              padding-bottom: max(112px, calc(env(safe-area-inset-bottom) + 100px)) !important;
            }
            [data-hero-grid].is-expanded:has(.public-hero-action-panel.is-minimized) {
              padding-bottom: max(52px, calc(env(safe-area-inset-bottom) + 44px)) !important;
            }
            /* 모바일: 소개글은 항상 영정 아래 (템플릿·드래그 위치와 무관) */
            [data-hero-grid] .public-hero-copy {
              width: 100% !important;
              max-width: 100% !important;
              min-width: 0 !important;
              padding: 8px 4px 4px !important;
              margin-top: 8px !important;
              z-index: 2 !important;
            }
            [data-hero-grid]:has(.public-template-portrait) .public-hero-copy {
              margin-top: calc(max(10px, env(safe-area-inset-top, 0px) + 56px) + min(36vw, 148px) * 4 / 3 + 16px) !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy {
              margin-top: 8px !important;
              padding: 4px 12px 0 !important;
              width: 100% !important;
              max-width: min(920px, 100%) !important;
              min-width: 0 !important;
              box-sizing: border-box !important;
              text-align: center !important;
            }
            [data-hero-grid].is-expanded:has(.public-template-portrait) .public-hero-copy {
              margin-top: calc(max(10px, env(safe-area-inset-top, 0px) + 48px) + min(38vw, 156px) * 4 / 3 + 12px) !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy.is-portrait-covering {
              width: 100% !important;
              max-width: min(920px, 100%) !important;
              z-index: 5 !important;
              margin-top: 12px !important;
            }
            [data-hero-grid] .public-hero-copy h1 {
              font-size: clamp(26px, 8vw, 36px) !important;
              margin-bottom: 10px !important;
              white-space: normal !important;
              overflow-wrap: anywhere !important;
              word-break: keep-all !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy h1 {
              font-size: clamp(20px, 4.5vh, 32px) !important;
              margin-bottom: 6px !important;
            }
            /* 영정 기본: 글 위(상단). 드래그(free-pos)·크게보기(covering)는 예외 */
            .public-template-portrait.is-nested:not(.is-covering):not(.is-free-pos),
            .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested:not(.is-covering):not(.is-free-pos) {
              left: 50% !important;
              top: max(10px, env(safe-area-inset-top, 0px) + 52px) !important;
              transform: translate(-50%, 0) !important;
              width: min(36vw, 148px) !important;
              height: calc(min(36vw, 148px) * 4 / 3) !important;
              z-index: 4 !important;
            }
            [data-hero-grid].is-expanded .public-template-portrait.is-nested:not(.is-covering):not(.is-free-pos),
            [data-hero-grid].is-expanded .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested:not(.is-covering):not(.is-free-pos) {
              top: max(10px, env(safe-area-inset-top, 0px) + 44px) !important;
              width: min(38vw, 156px) !important;
              height: calc(min(38vw, 156px) * 4 / 3) !important;
            }
            /* 드래그 이동 — CSS 변수 위치 허용 (크기는 free-size가 있을 때만 고정 해제) */
            .public-template-portrait.is-nested.is-free-pos:not(.is-covering),
            .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-pos:not(.is-covering) {
              left: var(--portrait-left, 50%) !important;
              top: var(--portrait-top, 52%) !important;
              transform: translate(-50%, -50%) !important;
              z-index: 4 !important;
            }
            .public-template-portrait.is-nested.is-free-pos:not(.is-covering):not(.is-free-size),
            .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-pos:not(.is-covering):not(.is-free-size) {
              width: min(36vw, 148px) !important;
              height: calc(min(36vw, 148px) * 4 / 3) !important;
            }
            [data-hero-grid].is-expanded .public-template-portrait.is-nested.is-free-pos:not(.is-covering):not(.is-free-size),
            [data-hero-grid].is-expanded .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-pos:not(.is-covering):not(.is-free-size) {
              width: min(38vw, 156px) !important;
              height: calc(min(38vw, 156px) * 4 / 3) !important;
            }
            /* 핀치·가장자리 크기 — 모바일에서도 CSS 변수 우선 */
            .public-template-portrait.is-nested.is-free-size:not(.is-covering),
            .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-size:not(.is-covering) {
              width: var(--portrait-w, 128px) !important;
              height: calc(var(--portrait-w, 128px) * 4 / 3) !important;
            }
            .public-template-portrait.is-covering:not(.is-frame-fit),
            .public-hero-stage > .public-template-portrait.is-frame-slot.is-covering {
              height: 100% !important;
              width: min(92%, calc(100% * 3 / 4)) !important;
              max-width: min(92vw, 520px) !important;
              top: 50% !important;
              left: 50% !important;
              transform: translate(-50%, -50%) !important;
              aspect-ratio: auto !important;
              z-index: 6 !important;
            }
            [data-hero-grid]:not(.is-expanded) .public-hero-motto {
              font-size: 13px !important;
              line-height: 1.55 !important;
              max-width: 100% !important;
              margin-left: auto !important;
              margin-right: auto !important;
              white-space: pre-wrap !important;
              word-break: keep-all !important;
              overflow-wrap: anywhere !important;
              display: -webkit-box;
              -webkit-line-clamp: 3;
              -webkit-box-orient: vertical;
              overflow: hidden;
            }
            /* 전체화면: 줄 수 고정(clamp) 대신 폭 기준 자동 줄바꿈 */
            [data-hero-grid].is-expanded .public-hero-motto {
              display: block !important;
              -webkit-line-clamp: unset !important;
              white-space: pre-wrap !important;
              word-break: keep-all !important;
              overflow-wrap: anywhere !important;
              width: 100% !important;
              max-width: 100% !important;
              overflow-x: hidden !important;
              overflow-y: auto !important;
              max-height: min(28vh, 220px) !important;
              font-size: clamp(12px, 1.8vh, 14px) !important;
              line-height: 1.55 !important;
              text-align: center !important;
              margin-left: auto !important;
              margin-right: auto !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy.is-portrait-covering .public-hero-motto {
              max-height: min(42vh, 280px) !important;
            }
            /* 소형 뷰포트: 헌화 시트만 축소 · 메시지 입력 시트는 높이 유지 */
            [data-hero-grid].is-expanded .public-hero-action-panel:not(.is-message) .public-hero-action-panel__sheet {
              height: min(42vh, 320px) !important;
              max-height: min(42vh, 320px) !important;
            }
            [data-hero-grid].is-expanded .public-hero-action-panel.is-message .public-hero-action-panel__sheet {
              height: min(calc(100dvh - 24px), 580px) !important;
              max-height: min(calc(100dvh - 24px), 580px) !important;
            }
          }
          /* 4분할 디스플레이: 세로가 짧은 창에서도 히어로 스크롤 금지 */
          @media (max-height: 720px) {
            [data-hero-grid].is-expanded {
              padding-top: max(6px, env(safe-area-inset-top)) !important;
              padding-bottom: max(88px, calc(env(safe-area-inset-bottom) + 76px)) !important;
              gap: 8px !important;
              overflow: hidden !important;
              max-height: 100dvh !important;
              align-content: center !important;
            }
            [data-hero-grid].is-expanded:has(.public-hero-action-panel.is-minimized) {
              padding-bottom: max(44px, calc(env(safe-area-inset-bottom) + 36px)) !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy {
              margin-top: 8px !important;
              padding: 2px 8px 0 !important;
              width: 100% !important;
              max-width: min(920px, 100%) !important;
            }
            [data-hero-grid].is-expanded:has(.public-template-portrait) .public-hero-copy {
              margin-top: calc(max(6px, env(safe-area-inset-top, 0px) + 36px) + min(32vw, 120px) * 4 / 3 + 8px) !important;
            }
            [data-hero-grid].is-expanded .public-template-portrait.is-nested:not(.is-covering):not(.is-free-pos),
            [data-hero-grid].is-expanded .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested:not(.is-covering):not(.is-free-pos) {
              top: max(6px, env(safe-area-inset-top, 0px) + 32px) !important;
              width: min(32vw, 120px) !important;
              height: calc(min(32vw, 120px) * 4 / 3) !important;
            }
            [data-hero-grid].is-expanded .public-template-portrait.is-nested.is-free-pos:not(.is-covering):not(.is-free-size),
            [data-hero-grid].is-expanded .public-hero-stage > .public-template-portrait.is-frame-slot.is-nested.is-free-pos:not(.is-covering):not(.is-free-size) {
              width: min(32vw, 120px) !important;
              height: calc(min(32vw, 120px) * 4 / 3) !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy h1 {
              font-size: clamp(18px, 5.5vh, 28px) !important;
              margin-bottom: 4px !important;
            }
            [data-hero-grid].is-expanded .public-hero-motto {
              display: block !important;
              -webkit-line-clamp: unset !important;
              white-space: pre-wrap !important;
              word-break: keep-all !important;
              overflow-wrap: anywhere !important;
              max-height: min(24vh, 160px) !important;
              font-size: clamp(11px, 2vh, 13px) !important;
              line-height: 1.5 !important;
            }
            [data-hero-grid].is-expanded .public-hero-copy.is-portrait-covering .public-hero-motto {
              max-height: min(36vh, 200px) !important;
            }
            [data-hero-grid].is-expanded .public-hero-action-panel:not(.is-message) .public-hero-action-panel__sheet {
              height: min(40vh, 260px) !important;
              max-height: min(40vh, 260px) !important;
            }
            [data-hero-grid].is-expanded .public-hero-action-panel.is-message .public-hero-action-panel__sheet {
              height: min(calc(100dvh - 16px), 520px) !important;
              max-height: min(calc(100dvh - 16px), 520px) !important;
            }
          }
          .public-hero-action-panel input,
          .public-hero-action-panel textarea,
          .public-hero-action-panel select {
            touch-action: manipulation !important;
            -webkit-user-select: text !important;
            user-select: text !important;
            pointer-events: auto !important;
            /* 전역 흰 배경 + 패널 인라인 밝은 글자색이 겹치지 않도록 */
            background-color: #ffffff !important;
            color: #1F2937 !important;
            -webkit-text-fill-color: #1F2937 !important;
            caret-color: #1F3556;
          }
          .public-hero-action-panel input::placeholder,
          .public-hero-action-panel textarea::placeholder {
            color: #9CA3AF !important;
            -webkit-text-fill-color: #9CA3AF !important;
            opacity: 1;
          }
        `}</style>
      </section>

      </div>{/* ── 히어로 슬롯 끝 ── */}

      {/* ── Life Story ── */}
      <section className="public-life-story" style={{ padding: "80px 32px", background: theme.sectionBg }}>
        <div style={{ maxWidth: 920, margin: "0 auto", textAlign: "center" }}>
          <div style={{
            fontSize: 11, fontWeight: 500, letterSpacing: "0.22em",
            textTransform: "uppercase", color: theme.eyebrow, marginBottom: 14,
          }}>인생 이야기</div>
          {/* title = 추모관명 정본, memorial_name = 감성 부제(다를 때만 보조) */}
          {(room.title || room.memorial_name) && (
            <h2 style={{
              fontSize: 28, fontWeight: 700, color: theme.ink,
              margin: "0 0 20px", letterSpacing: "-0.018em",
              whiteSpace: "pre-line", wordBreak: "keep-all",
            }}>
              {(room.title || "").trim()
                || (room.memorial_name || "").replace(/\\n/g, "\n").trim()}
            </h2>
          )}
          <div style={{
            height: 1, width: 60,
            background: `linear-gradient(90deg, transparent, ${theme.accent}, transparent)`,
            margin: "0 auto 36px",
          }} />
          {lifeStoryText && (
            <p style={{
              fontSize: 16, lineHeight: 1.8, color: theme.muted,
              margin: 0, letterSpacing: "-0.011em",
              wordBreak: "keep-all", overflowWrap: "break-word",
              whiteSpace: "pre-line",
            }}>{lifeStoryText}</p>
          )}
          <div style={{ marginTop: 36 }}>
            <MemorialTributeActions
              roomId={room.id}
              counts={tributeCounts}
              onCountsChange={setTributeCounts}
              accentColor={theme.accent}
              inkColor={theme.muted}
            />
            <div style={{ textAlign: "center", marginTop: 4 }}>
              <button
                type="button"
                onClick={() => openMemorialPanel("tribute")}
                style={{
                  padding: "10px 18px",
                  background: "transparent",
                  border: `1px solid ${theme.cardBorder || T.navy100}`,
                  borderRadius: 2,
                  color: theme.navy || T.navy700,
                  fontFamily: T.font,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                전체화면에서 헌화 · 메시지 →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 부고장 (공개된 경우만) ── */}
      {funeralNotice && (
        <section style={{ padding: "0 32px 80px", background: theme.sectionBg }}>
          <FuneralNoticeCard
            notice={funeralNotice}
            compact
            noticeUrl={`${typeof window !== "undefined" ? window.location.origin : ""}/memorial/${id}/notice`}
          />
          <div style={{ textAlign: "center", marginTop: 16 }}>
            <a
              href={`/memorial/${id}/notice`}
              style={{ fontSize: 13, color: theme.eyebrow || T.gold700, fontWeight: 600, textDecoration: "none" }}
            >
              부고장 단독 보기 · 전달용 문구 복사 →
            </a>
          </div>
        </section>
      )}

      {/* ── 통계바 ── */}
      <section className="public-stats-section" style={{ padding: "0 32px 48px", background: theme.sectionBg }}>
        <div className="public-stats-grid" style={{
          maxWidth: 920, margin: "0 auto",
          background: theme.paper, borderRadius: T.rLg,
          padding: "24px 20px",
          boxShadow: T.shadowMd,
          border: `1px solid ${theme.cardBorder}`,
          display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: 0,
        }}>
          {[
            ["방문자", "명", room.visit_count || 0],
            ["메시지", "건", guestbookMessages.length],
            ["사진", "장", photos.length],
            ["AI영상", "편", room.ai_video_count || 0],
          ].map(([label, unit, num], i) => (
            <div key={label} style={{
              textAlign: "center",
              padding: "8px 6px",
              minWidth: 0,
              borderRight: i < 3 ? `1px solid ${theme.cardBorder}` : "none",
            }}>
              <div style={{
                fontSize: 28, fontWeight: 700, color: theme.navy,
                letterSpacing: "-0.02em", marginBottom: 6, lineHeight: 1.1,
                wordBreak: "keep-all",
              }}>
                {Number(num).toLocaleString()}
                <span style={{ fontSize: 12, fontWeight: 600, color: theme.accent, marginLeft: 3 }}>
                  {unit}
                </span>
              </div>
              <div style={{
                fontSize: 12, fontWeight: 600, color: theme.muted,
                letterSpacing: "-0.01em", wordBreak: "keep-all", whiteSpace: "nowrap",
              }}>{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── 추모록 6카드 ── */}
      <div id="guestbook-section">
        <GuestbookSection
          roomId={id}
          messages={guestbookMessages}
          onMessagesChange={handleGuestbookMessagesChange}
        />
      </div>

      {/* ── 사진 모자이크 ── */}
      {photos.length > 0 && (
        <section style={{ padding: "80px 32px", background: T.cream }}>
          <div style={{ maxWidth: 1200, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: 48 }}>
              <div style={{
                fontSize: 11, fontWeight: 500, letterSpacing: "0.22em",
                textTransform: "uppercase", color: T.gold700, marginBottom: 12,
              }}>memories in photos</div>
              <h2 style={{
                fontSize: 32, fontWeight: 700, color: T.ink900,
                margin: 0, letterSpacing: "-0.018em",
              }}>빛나는 순간들</h2>
            </div>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 12,
            }}>
              {photos.map((photo, i) => (
                <div key={photo.id || i} style={{
                  aspectRatio: i === 0 ? "3/4" : "1",
                  background: `url(${getImageSrc(photo.photo_url || photo.url)}) center/cover`,
                  borderRadius: T.rSm,
                  gridColumn: i === 0 ? "span 2" : "span 1",
                  gridRow:    i === 0 ? "span 2" : "span 1",
                }} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── CTA ── */}
      <section style={{
        padding: "88px 32px", textAlign: "center",
        color: "#F5F1E8",
        background: [
          "linear-gradient(135deg, rgba(31,53,86,0.92), rgba(48,77,115,0.88))",
          "url(/assets/bg-memorial-park.jpg) center/cover",
        ].join(", "),
      }}>
        <div style={{
          fontSize: 11, fontWeight: 500, letterSpacing: "0.22em",
          textTransform: "uppercase", color: "var(--eruso-gold-600)", marginBottom: 12,
        }}>join us</div>
        <h2 style={{
          fontSize: "clamp(28px,5vw,40px)", fontWeight: 700,
          color: "#F5F1E8", margin: "0 0 14px", letterSpacing: "-0.022em",
        }}>따뜻한 마음을 남겨 주세요</h2>
        <div style={{
          height: 1, width: 60,
          background: "linear-gradient(90deg, transparent, var(--eruso-gold-600), transparent)",
          margin: "0 auto 18px",
        }} />
        <p style={{
          fontSize: 16, lineHeight: 1.7, color: "rgba(245,241,232,0.78)",
          maxWidth: 460, margin: "0 auto 32px",
        }}>
          가족에게 큰 위로가 됩니다.<br />
          이름과 한 줄의 마음만으로도 충분합니다.
        </p>
        <button
          type="button"
          onClick={() => openMemorialPanel("message")}
          style={{
            padding: "18px 40px",
            background: "linear-gradient(135deg, #C7A65B, #D4B56E)",
            border: "none",
            borderRadius: 2, color: "#1A1613",
            fontFamily: T.font, fontSize: 18, fontWeight: 800, cursor: "pointer",
            boxShadow: "0 12px 28px rgba(199,166,91,0.4)",
            display: "inline-flex", alignItems: "center", gap: 10,
            letterSpacing: "-0.02em",
            minHeight: 56,
          }}>
          <PencilLine size={22} weight="bold" /> 메시지 남기기
        </button>
        <p style={{
          margin: "14px 0 0",
          fontSize: 13,
          color: "rgba(245,241,232,0.7)",
          fontFamily: T.font,
        }}>
          버튼을 누르면 바로 작성할 수 있습니다
        </p>
      </section>

      {/* ── 다크 풋터 ── */}
      <footer style={{
        width: "100%",
        marginLeft: 0,
        position: "relative",
        zIndex: 10,
        boxSizing: "border-box",
        padding: "40px 32px 50px",
        background: "var(--eruso-navy-900, #1F3556)",
        color: "rgba(245,241,232,0.55)",
        textAlign: "center",
        /* boxShadow: "0 -2px 8px rgba(0, 0, 0, 0.7)",*/
      }}>
        <IrusoLogo 
          height={60} 
          light 
          style={{ marginBottom: 14, display: "block", margin: "0 auto 14px" }} 
        />

        {/* 공통 스타일은 부모 div에 한 번만 선언 */}
        <div style={{ 
          fontSize: 12, 
          lineHeight: 1.0, 
          textAlign: "center", 
          letterSpacing: "normal" 
        }}>
          <div>
            본점주소 : 세종특별자치시 조치원읍 장안로 41, 세종창업빌 104호 | 대표 : 강동안 | 
            사업자등록번호 : 627-29-01241 | 대표번호 : 010-2960-8688 | 이메일 : dn5901@eruso.co.kr
          </div>
          
          {/* 자식은 레이아웃(marginTop)만 제어 */}
          <div style={{ marginTop: 8, opacity: 0.8 }}>
            Copyright ⓒ 2026 이루소 Online Eternal Memory 공식홈페이지 All rights reserved.
          </div>
        </div>
        <SiteLegalLinks variant="dark" />
        <SiteFooterGuideRow onShare={handleCopyShareUrl} />
      </footer>

      {/* BGM fallback — Web Audio 실패 시에만 play(). onEnded는 playBgmBuffer에서 등록 */}
      {bgmUrl && (
        <audio
          ref={bgmRef}
          src={bgmUrl}
          loop={bgmShouldLoop}
          preload="none"
          aria-hidden="true"
          style={{ display: "none" }}
        />
      )}

      {admitted && isFamilyViewer && room && (
        <FamilyMemorialTools
          roomId={id}
          room={room}
          currentUser={familyUser}
          onOpenGuestbook={() => openMemorialPanel("message")}
          onOpenTribute={() => openMemorialPanel("tribute")}
          onRoomPatched={(patch) => {
            if (!patch || typeof patch !== "object") return;
            setRoom((prev) => (prev ? { ...prev, ...patch } : prev));
          }}
        />
      )}

      {/* 고인 영상 — body 포털 단일 인스턴스 (전체화면↔복구·리사이즈에도 재생 유지) */}
      {heroDeceasedActive && approvedDeceasedVideo
        && typeof document !== "undefined"
        && createPortal(
          renderDeceasedPlayer(deceasedPanelFullscreen),
          document.body,
        )}
      {/* 고인 음성 — 영상과 독립 포털 (동시 재생) */}
      {heroDeceasedAudioActive && approvedDeceasedAudio
        && typeof document !== "undefined"
        && createPortal(
          renderDeceasedAudioPlayer(),
          document.body,
        )}
    </div>
  );
}

export default MemorialPublicView;
