/**

 * 공개 추모관 템플릿 테마 토큰

 * MemorialPublicView 루트에 CSS 변수로 주입

 * MemorialDetail 선택 UI의 단일 소스

 */

export const PUBLIC_TEMPLATES = [

  {

    id: "classic",

    label: "클래식",

    description: "따뜻한 세피아와 금빛 액센트 — 격조 있는 추모",

    tags: ["전통", "온기", "금빛"],

    concept: "격조",

  },

  {

    id: "modern",

    label: "모던",

    description: "깊은 네이비와 맑은 여백 — 절제된 현대미",

    tags: ["절제", "네이비", "선"],

    concept: "현대",

  },

  {

    id: "garden",

    label: "가든",

    description: "연한 녹빛과 햇살 — 자연이 감싸는 위로",

    tags: ["자연", "녹빛", "위로"],

    concept: "자연",

  },

  {

    id: "minimalist",

    label: "미니멀",

    description: "담백한 회색 톤과 넓은 여백 — 고요한 평온",

    tags: ["여백", "담백", "평온"],

    concept: "여백",

  },

  {

    id: "serene",

    label: "세레네",

    description: "안개 낀 새벽빛 — 은은하고 메모리틱한 조화",

    tags: ["새벽", "안개", "기억"],

    concept: "새벽",

  },

  {

    id: "lantern",

    label: "등불",

    description: "낮은 촛불과 앰버 빛 — 밤의 따뜻한 기억",

    tags: ["촛불", "앰버", "밤"],

    concept: "밤",

  },

  {

    id: "hanok",

    label: "한옥",

    description: "창호지 빛과 먹빛 기둥 — 한국의 고요한 품격",

    tags: ["한옥", "전통", "창호"],

    concept: "한국",

  },

  {

    id: "ocean",

    label: "바다",

    description: "수평선과 청록 물결 — 끝없이 이어지는 기억",

    tags: ["바다", "청록", "수평선"],

    concept: "바다",

  },

  {

    id: "blossom",

    label: "벚꽃",

    description: "연분홍 꽃잎과 봄바람 — 잠시 머물다 가는 아름다움",

    tags: ["봄", "분홍", "꽃"],

    concept: "봄",

  },

  {

    id: "inkwash",

    label: "수묵",

    description: "먹과 여백의 대화 — 담담한 동양미",

    tags: ["수묵", "먹", "여백"],

    concept: "동양",

  },

  {

    id: "aurora",

    label: "오로라",

    description: "밤하늘 위의 빛무리 — 신비로운 위로",

    tags: ["오로라", "보라", "밤하늘"],

    concept: "신비",

  },

  {

    id: "sunset",

    label: "노을",

    description: "석양 로즈와 앰버 — 하루를 고요히 마무리하는 빛",

    tags: ["노을", "로즈", "석양"],

    concept: "석양",

  },

  {

    id: "snowfall",

    label: "설경",

    description: "흰 눈과 차가운 공기 — 맑고 고요한 안식",

    tags: ["겨울", "눈", "청량"],

    concept: "겨울",

  },

  {

    id: "rosewood",

    label: "목재",

    description: "따뜻한 결이 살아있는 나무 — 집처럼 포근한 공간",

    tags: ["목재", "온기", "결"],

    concept: "온기",

  },

  {

    id: "lotus",

    label: "연꽃",

    description: "맑은 연분홍과 연못의 녹빛 — 정갈한 평온",

    tags: ["연꽃", "평온", "맑음"],

    concept: "평온",

  },

  {

    id: "starlight",

    label: "별빛",

    description: "깊은 밤과 은빛 별 — 멀리서 빛나는 기억",

    tags: ["별", "밤", "은빛"],

    concept: "밤하늘",

  },

  {

    id: "lavender",

    label: "라벤더",

    description: "연보라 들판의 숨결 — 부드러운 위로의 향",

    tags: ["라벤더", "보라", "위로"],

    concept: "향기",

  },

  {

    id: "celadon",

    label: "청자",

    description: "비취빛 유약의 은은함 — 한국 도자의 결",

    tags: ["청자", "비취", "도자"],

    concept: "도자",

  },

  {
    id: "calm_sea",
    label: "고요한 바다",
    description: "잔잔한 파도가 이어지는 영상 — 깊은 위로의 흐름",
    tags: ["영상", "바다", "고요"],
    concept: "영상",
    heroKind: "video",
  },
  {
    id: "soft_snow",
    label: "눈 내리는 풍경",
    description: "하늘에서 내려앉는 눈 — 고요히 쌓이는 기억",
    tags: ["영상", "눈", "겨울"],
    concept: "영상",
    heroKind: "video",
  },
  {
    id: "sky_soar",
    label: "하늘 위를 나르며",
    description: "드넓은 하늘을 가르는 영상 — 자유롭게 떠오르는 마음",
    tags: ["영상", "하늘", "비상"],
    concept: "영상",
    heroKind: "video",
  },
  {
    id: "cloud_pass",
    label: "구름 사이를 가로질러",
    description: "구름 사이로 스며드는 빛 — 하늘길을 걷는 듯한 추모",
    tags: ["영상", "구름", "빛"],
    concept: "영상",
    heroKind: "video",
  },

];



export const PUBLIC_TEMPLATE_IDS = PUBLIC_TEMPLATES.map((t) => t.id);



const TEMPLATE_HERO_IMAGES = {
  classic: "/assets/template-classic.jpg",
  modern: "/assets/template-modern.jpg",
  garden: "/assets/template-garden.jpg",
  minimalist: "/assets/template-minimal.jpg",
  serene: "/assets/template-serene.jpg",
  lantern: "/assets/template-lantern.jpg",
  hanok: "/assets/template-hanok.jpg",
  ocean: "/assets/template-ocean.jpg",
  blossom: "/assets/template-blossom.jpg",
  inkwash: "/assets/template-inkwash.jpg",
  aurora: "/assets/template-aurora.jpg",
  sunset: "/assets/template-sunset.jpg",
  snowfall: "/assets/template-snowfall.jpg",
  rosewood: "/assets/template-rosewood.jpg",
  lotus: "/assets/template-lotus.jpg",
  starlight: "/assets/template-starlight.jpg",
  lavender: "/assets/template-lavender.jpg",
  celadon: "/assets/template-celadon.jpg",
  calm_sea: "/assets/template-ocean.jpg",
  soft_snow: "/assets/template-snowfall.jpg",
  sky_soar: "/assets/template-starlight.jpg",
  cloud_pass: "/assets/template-serene.jpg",
};

/** 영상 템플릿 — 공개 히어로 기본 루프 (커스텀 bg_video 가 있으면 그쪽 우선) */
const TEMPLATE_HERO_VIDEOS = {
  calm_sea: {
    src: "/assets/videos/calm-sea.mp4",
    poster: "/assets/template-ocean.jpg",
  },
  soft_snow: {
    src: "/assets/videos/soft-snow.mp4",
    poster: "/assets/template-snowfall.jpg",
  },
  sky_soar: {
    src: "/assets/videos/sky-soar.mp4",
    poster: "/assets/template-starlight.jpg",
  },
  cloud_pass: {
    src: "/assets/videos/cloud-pass.mp4",
    poster: "/assets/template-serene.jpg",
  },
};

/** mp4 교체 시 이 값만 올리면 브라우저 캐시 우회 */
const TEMPLATE_VIDEO_CACHE_BUST = "20260807c";

/**
 * 액자형 템플릿 — 초상화 슬롯 (템플릿 이미지 기준 0~100%)
 * scene: 배경 블렌드(페더) 유지 / frame: 개구부에 딱 맞게, 페더 제거
 */
const TEMPLATE_PORTRAIT_FIT = {
  // classic은 다른 씬 템플릿과 동일하게 cover(와이드) — 세로 액자 plane 미사용
  lantern: {
    mode: "frame",
    slot: { x: 39.0, y: 32.0, w: 23.0, h: 33.0 },
    imageAspect: 800 / 1200,
  },
};

export function getPublicTemplateHeroImage(templateId) {
  return TEMPLATE_HERO_IMAGES[templateId] || TEMPLATE_HERO_IMAGES.classic;
}

/** @returns {{ src: string, poster: string } | null} */
export function getPublicTemplateHeroVideo(templateId) {
  const base = TEMPLATE_HERO_VIDEOS[templateId];
  if (!base) return null;
  const sep = base.src.includes("?") ? "&" : "?";
  return {
    ...base,
    src: `${base.src}${sep}v=${TEMPLATE_VIDEO_CACHE_BUST}`,
  };
}

export function isPublicTemplateVideo(templateId) {
  return Boolean(TEMPLATE_HERO_VIDEOS[templateId]);
}

/** @returns {{ mode: 'frame'|'scene', slot?: {x,y,w,h}, imageAspect?: number }} */
export function getPublicTemplatePortraitFit(templateId) {
  return TEMPLATE_PORTRAIT_FIT[templateId] || { mode: "scene" };
}

/** object-fit:contain 시 실제 이미지 박스 (컨테이너 좌표) */
export function computeContainedImageRect(containerW, containerH, imageAspect) {
  if (!containerW || !containerH || !imageAspect) {
    return { left: 0, top: 0, width: containerW || 0, height: containerH || 0 };
  }
  const ca = containerW / containerH;
  if (ca > imageAspect) {
    const height = containerH;
    const width = height * imageAspect;
    return { left: (containerW - width) / 2, top: 0, width, height };
  }
  const width = containerW;
  const height = width / imageAspect;
  return { left: 0, top: (containerH - height) / 2, width, height };
}

/**
 * <img object-fit:contain> 의 실제 그려진 콘텐츠 박스 (viewport 좌표)
 */
export function getRenderedContainBox(imgEl) {
  if (!imgEl) return null;
  const nw = imgEl.naturalWidth;
  const nh = imgEl.naturalHeight;
  if (!nw || !nh) return null;
  const br = imgEl.getBoundingClientRect();
  if (!br.width || !br.height) return null;
  const inner = computeContainedImageRect(br.width, br.height, nw / nh);
  return {
    left: br.left + inner.left,
    top: br.top + inner.top,
    width: inner.width,
    height: inner.height,
  };
}

/**
 * 이미지% 슬롯 → 컨테이너 스타일
 * 중심점 + translate(-50%,-50%) — covering 전환과 transform 기준을 맞춤
 */
export function portraitSlotToStyle(contained, slot, { covering = false, containerW = 0, containerH = 0 } = {}) {
  if (!contained || !slot) return null;

  const slotW = (slot.w / 100) * contained.width;
  const slotH = (slot.h / 100) * contained.height;
  const slotCx = contained.left + ((slot.x + slot.w / 2) / 100) * contained.width;
  const slotCy = contained.top + ((slot.y + slot.h / 2) / 100) * contained.height;

  if (covering) {
    const coverW = Math.min(containerW * 0.42 || slotW * 2.8, 380);
    const coverH = coverW * (slotH / Math.max(slotW, 1));
    return {
      left: containerW / 2,
      top: containerH / 2,
      width: coverW,
      height: coverH,
      transform: "translate(-50%, -50%)",
    };
  }

  return {
    left: slotCx,
    top: slotCy,
    width: slotW,
    height: slotH,
    transform: "translate(-50%, -50%)",
  };
}



const THEMES = {

  classic: {

    pageBg: "linear-gradient(180deg, #F7F1E6 0%, #F3EDE2 45%, #EEE7DA 100%)",

    sectionBg: "#F7F1E6",

    paper: "#FFFaf5",

    ink: "#3A2E22",

    muted: "#7A6A58",

    accent: "#B8955A",

    accentSoft: "rgba(184,149,90,0.18)",

    navy: "#4A3728",

    heroOverlay: "transparent",

    heroParticles: "rgba(212,175,110,0.35)",

    cardBorder: "rgba(184,149,90,0.22)",

    eyebrow: "#A8843A",

  },

  modern: {

    pageBg: "linear-gradient(180deg, #F4F6F9 0%, #EEF1F5 50%, #E8ECF2 100%)",

    sectionBg: "#F4F6F9",

    paper: "#FFFFFF",

    ink: "#1A2332",

    muted: "#64748B",

    accent: "#3B5B84",

    accentSoft: "rgba(59,91,132,0.14)",

    navy: "#1F3556",

    heroOverlay: "transparent",

    heroParticles: "rgba(148,163,184,0.4)",

    cardBorder: "rgba(31,53,86,0.10)",

    eyebrow: "#64748B",

  },

  garden: {

    pageBg: "linear-gradient(180deg, #F3F6F0 0%, #EEF3EA 50%, #E7EFE3 100%)",

    sectionBg: "#F3F6F0",

    paper: "#FBFFF8",

    ink: "#2F3B2E",

    muted: "#6B7A68",

    accent: "#6B8F71",

    accentSoft: "rgba(107,143,113,0.16)",

    navy: "#3D5340",

    heroOverlay: "transparent",

    heroParticles: "rgba(180,210,160,0.35)",

    cardBorder: "rgba(107,143,113,0.20)",

    eyebrow: "#5F7F64",

  },

  minimalist: {

    pageBg: "linear-gradient(180deg, #F7F7F5 0%, #F2F2F0 50%, #ECECE8 100%)",

    sectionBg: "#F7F7F5",

    paper: "#FFFFFF",

    ink: "#2C2C2A",

    muted: "#8A8A84",

    accent: "#8B8B82",

    accentSoft: "rgba(139,139,130,0.14)",

    navy: "#3A3A36",

    heroOverlay: "transparent",

    heroParticles: "rgba(200,200,190,0.3)",

    cardBorder: "rgba(0,0,0,0.06)",

    eyebrow: "#8B8B82",

  },

  serene: {

    pageBg: "linear-gradient(180deg, #F2F5F7 0%, #EEF2F4 48%, #E8EEF1 100%)",

    sectionBg: "#F2F5F7",

    paper: "#FAFCFD",

    ink: "#2A3540",

    muted: "#6E7C88",

    accent: "#7A92A4",

    accentSoft: "rgba(122,146,164,0.16)",

    navy: "#344554",

    heroOverlay: "transparent",

    heroParticles: "rgba(190,210,220,0.35)",

    cardBorder: "rgba(122,146,164,0.18)",

    eyebrow: "#6E8494",

  },

  lantern: {

    pageBg: "linear-gradient(180deg, #F6F0E8 0%, #F1E9DE 48%, #EBE2D4 100%)",

    sectionBg: "#F6F0E8",

    paper: "#FFFBF5",

    ink: "#3A2F24",

    muted: "#8A7360",

    accent: "#C4894A",

    accentSoft: "rgba(196,137,74,0.16)",

    navy: "#4A3524",

    heroOverlay: "transparent",

    heroParticles: "rgba(255,200,120,0.28)",

    cardBorder: "rgba(196,137,74,0.22)",

    eyebrow: "#B87A3A",

  },

  hanok: {

    pageBg: "linear-gradient(180deg, #F5F0E8 0%, #EFE8DC 48%, #E8E0D2 100%)",

    sectionBg: "#F5F0E8",

    paper: "#FFFCF7",

    ink: "#2C2418",

    muted: "#7A6B55",

    accent: "#8B6914",

    accentSoft: "rgba(139,105,20,0.14)",

    navy: "#3D3224",

    heroOverlay: "transparent",

    heroParticles: "rgba(210,190,150,0.32)",

    cardBorder: "rgba(139,105,20,0.20)",

    eyebrow: "#7A5C12",

  },

  ocean: {

    pageBg: "linear-gradient(180deg, #F0F6F7 0%, #E8F1F3 48%, #E0EBEE 100%)",

    sectionBg: "#F0F6F7",

    paper: "#F7FCFD",

    ink: "#1E3338",

    muted: "#5E7A80",

    accent: "#3D7A86",

    accentSoft: "rgba(61,122,134,0.14)",

    navy: "#244850",

    heroOverlay: "transparent",

    heroParticles: "rgba(140,200,210,0.32)",

    cardBorder: "rgba(61,122,134,0.18)",

    eyebrow: "#3D7A86",

  },

  blossom: {

    pageBg: "linear-gradient(180deg, #FBF4F6 0%, #F7EEF1 48%, #F3E8EC 100%)",

    sectionBg: "#FBF4F6",

    paper: "#FFF9FB",

    ink: "#3A2A30",

    muted: "#8A6B74",

    accent: "#C4788A",

    accentSoft: "rgba(196,120,138,0.14)",

    navy: "#5A3A44",

    heroOverlay: "transparent",

    heroParticles: "rgba(240,180,195,0.35)",

    cardBorder: "rgba(196,120,138,0.20)",

    eyebrow: "#B06878",

  },

  inkwash: {

    pageBg: "linear-gradient(180deg, #F4F3F1 0%, #EEECEA 48%, #E8E5E2 100%)",

    sectionBg: "#F4F3F1",

    paper: "#FAF9F7",

    ink: "#1C1C1A",

    muted: "#6E6B66",

    accent: "#4A4844",

    accentSoft: "rgba(74,72,68,0.12)",

    navy: "#2A2826",

    heroOverlay: "transparent",

    heroParticles: "rgba(160,155,148,0.28)",

    cardBorder: "rgba(0,0,0,0.08)",

    eyebrow: "#5A5752",

  },

  aurora: {

    pageBg: "linear-gradient(180deg, #F2F0F7 0%, #ECEAF4 48%, #E6E3F0 100%)",

    sectionBg: "#F2F0F7",

    paper: "#FAF8FD",

    ink: "#2A2440",

    muted: "#6E6688",

    accent: "#6B5B95",

    accentSoft: "rgba(107,91,149,0.14)",

    navy: "#3A3058",

    heroOverlay: "transparent",

    heroParticles: "rgba(160,140,220,0.30)",

    cardBorder: "rgba(107,91,149,0.18)",

    eyebrow: "#6B5B95",

  },

  sunset: {

    pageBg: "linear-gradient(180deg, #FBF3EC 0%, #F6EBE2 48%, #F1E3D6 100%)",

    sectionBg: "#FBF3EC",

    paper: "#FFF9F4",

    ink: "#3A2A22",

    muted: "#8A6E5C",

    accent: "#D4784A",

    accentSoft: "rgba(212,120,74,0.16)",

    navy: "#5A3828",

    heroOverlay: "transparent",

    heroParticles: "rgba(255,170,120,0.30)",

    cardBorder: "rgba(212,120,74,0.22)",

    eyebrow: "#C06838",

  },

  snowfall: {

    pageBg: "linear-gradient(180deg, #F5F7FA 0%, #F0F3F7 48%, #EAEFF4 100%)",

    sectionBg: "#F5F7FA",

    paper: "#FFFFFF",

    ink: "#2A3340",

    muted: "#7A8794",

    accent: "#7A9BB0",

    accentSoft: "rgba(122,155,176,0.14)",

    navy: "#3A4A58",

    heroOverlay: "transparent",

    heroParticles: "rgba(220,230,240,0.45)",

    cardBorder: "rgba(122,155,176,0.16)",

    eyebrow: "#6A8A9E",

  },

  rosewood: {

    pageBg: "linear-gradient(180deg, #F6F0EA 0%, #F1E9E1 48%, #EBE2D8 100%)",

    sectionBg: "#F6F0EA",

    paper: "#FFFBF7",

    ink: "#3A2C24",

    muted: "#8A7364",

    accent: "#A0674A",

    accentSoft: "rgba(160,103,74,0.14)",

    navy: "#4A3428",

    heroOverlay: "transparent",

    heroParticles: "rgba(200,160,130,0.30)",

    cardBorder: "rgba(160,103,74,0.20)",

    eyebrow: "#8A5840",

  },

  lotus: {

    pageBg: "linear-gradient(180deg, #F7F5F2 0%, #F2F0EC 45%, #EDEAE4 100%)",

    sectionBg: "#F7F5F2",

    paper: "#FFFCFA",

    ink: "#2E352E",

    muted: "#6E7A6E",

    accent: "#9A7A88",

    accentSoft: "rgba(154,122,136,0.14)",

    navy: "#3A4840",

    heroOverlay: "transparent",

    heroParticles: "rgba(220,190,200,0.30)",

    cardBorder: "rgba(154,122,136,0.18)",

    eyebrow: "#8A6A78",

  },

  starlight: {

    pageBg: "linear-gradient(180deg, #EEF0F5 0%, #E8EBF2 48%, #E2E6EE 100%)",

    sectionBg: "#EEF0F5",

    paper: "#F8F9FC",

    ink: "#1A2238",

    muted: "#646E88",

    accent: "#5A6A9A",

    accentSoft: "rgba(90,106,154,0.14)",

    navy: "#1E2A48",

    heroOverlay: "transparent",

    heroParticles: "rgba(200,210,255,0.35)",

    cardBorder: "rgba(90,106,154,0.16)",

    eyebrow: "#5A6A9A",

  },

  lavender: {

    pageBg: "linear-gradient(180deg, #F5F2F8 0%, #F0ECF4 48%, #EAE5F0 100%)",

    sectionBg: "#F5F2F8",

    paper: "#FCFAFD",

    ink: "#32283A",

    muted: "#7A6E88",

    accent: "#8B7AA8",

    accentSoft: "rgba(139,122,168,0.14)",

    navy: "#443858",

    heroOverlay: "transparent",

    heroParticles: "rgba(190,175,220,0.32)",

    cardBorder: "rgba(139,122,168,0.18)",

    eyebrow: "#7A6A98",

  },

  celadon: {

    pageBg: "linear-gradient(180deg, #F0F5F3 0%, #EAF1EE 48%, #E3EBE7 100%)",

    sectionBg: "#F0F5F3",

    paper: "#F7FCFA",

    ink: "#243832",

    muted: "#5E7A70",

    accent: "#5A8A7A",

    accentSoft: "rgba(90,138,122,0.14)",

    navy: "#2E4A40",

    heroOverlay: "transparent",

    heroParticles: "rgba(150,200,180,0.30)",

    cardBorder: "rgba(90,138,122,0.18)",

    eyebrow: "#4A7A6A",

  },

  calm_sea: {
    pageBg: "linear-gradient(180deg, #F0F6F7 0%, #E8F1F3 48%, #E0EBEE 100%)",
    sectionBg: "#F0F6F7",
    paper: "#F7FCFD",
    ink: "#1E3338",
    muted: "#5E7A80",
    accent: "#3D7A86",
    accentSoft: "rgba(61,122,134,0.14)",
    navy: "#244850",
    heroOverlay: "transparent",
    heroParticles: "rgba(140,200,210,0.28)",
    cardBorder: "rgba(61,122,134,0.18)",
    eyebrow: "#3D7A86",
  },

  soft_snow: {
    pageBg: "linear-gradient(180deg, #F5F7FA 0%, #F0F3F7 48%, #EAEFF4 100%)",
    sectionBg: "#F5F7FA",
    paper: "#FFFFFF",
    ink: "#2A3340",
    muted: "#7A8794",
    accent: "#7A9BB0",
    accentSoft: "rgba(122,155,176,0.14)",
    navy: "#3A4A58",
    heroOverlay: "transparent",
    heroParticles: "rgba(220,230,240,0.42)",
    cardBorder: "rgba(122,155,176,0.16)",
    eyebrow: "#6A8A9E",
  },

  sky_soar: {
    pageBg: "linear-gradient(180deg, #F2F5FA 0%, #EAEFF6 48%, #E2E8F2 100%)",
    sectionBg: "#F2F5FA",
    paper: "#F8FAFD",
    ink: "#1A2238",
    muted: "#646E88",
    accent: "#5A6A9A",
    accentSoft: "rgba(90,106,154,0.14)",
    navy: "#1E2A48",
    heroOverlay: "transparent",
    heroParticles: "rgba(200,210,255,0.30)",
    cardBorder: "rgba(90,106,154,0.16)",
    eyebrow: "#5A6A9A",
  },

  cloud_pass: {
    pageBg: "linear-gradient(180deg, #F4F6F8 0%, #EEF1F4 48%, #E8ECF0 100%)",
    sectionBg: "#F4F6F8",
    paper: "#FAFBFC",
    ink: "#2A3340",
    muted: "#6E7A88",
    accent: "#6A7E92",
    accentSoft: "rgba(106,126,146,0.14)",
    navy: "#3A4858",
    heroOverlay: "transparent",
    heroParticles: "rgba(230,235,245,0.38)",
    cardBorder: "rgba(106,126,146,0.16)",
    eyebrow: "#5A7088",
  },

};



export function getPublicTemplateTheme(templateId) {

  const id = THEMES[templateId] ? templateId : "classic";

  return { id, ...THEMES[id] };

}



export function getPublicTemplateLabel(templateId) {

  const found = PUBLIC_TEMPLATES.find((t) => t.id === templateId);

  if (found) return found.label;

  if (templateId === "minimal") return "미니멀";

  return templateId || "클래식";

}



/** MemorialDetail 선택 카드용 */

export function getMemorialTemplateOptions() {

  return PUBLIC_TEMPLATES.map((t) => {

    const theme = getPublicTemplateTheme(t.id);

    return {

      id: t.id,

      label: t.label,

      className: t.id === "minimalist" ? "minimal" : t.id,

      image: getPublicTemplateHeroImage(t.id),

      description: t.description,

      tags: t.tags,

      concept: t.concept,

      accent: theme.accent,

      heroKind: t.heroKind || "image",

      video: getPublicTemplateHeroVideo(t.id),

    };

  });

}



export function publicThemeCssVars(theme) {

  return {

    "--pub-page-bg": theme.pageBg,

    "--pub-section-bg": theme.sectionBg,

    "--pub-paper": theme.paper,

    "--pub-ink": theme.ink,

    "--pub-muted": theme.muted,

    "--pub-accent": theme.accent,

    "--pub-accent-soft": theme.accentSoft,

    "--pub-navy": theme.navy,

    "--pub-eyebrow": theme.eyebrow,

    "--pub-card-border": theme.cardBorder,

  };

}


