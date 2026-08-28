/** 화면 안내 — 사용자(쉬운 표현) / 운영관리자(기술 가이드) */

export const DISPLAY_GUIDE_PATH = "/guide/display";
export const DISPLAY_GUIDE_ADMIN_PATH = "/guide/display/admin";

export const USER_DISPLAY_GUIDE = {
  title: "화면이 잘 보이지 않을 때",
  lead: "로그인·회원가입 화면이 잘리거나 어색하게 보이면, 아래 방법을 순서대로 확인해 주세요.",
  tips: [
    {
      icon: "🔍",
      title: "화면 크기를 맞춰 주세요",
      body: "아래 ‘화면 크기’에서 작게·보통·조금 크게·크게·가장 크게를 고를 수 있습니다. 브라우저 확대/축소는 100%로 두고, 글자만 키우는 편이 덜 잘립니다.",
    },
    {
      icon: "🌐",
      title: "추천 브라우저로 접속해 주세요",
      body: "Chrome(크롬), Safari(사파리), Edge(엣지)에서 가장 잘 보입니다. 오래된 브라우저는 이용이 어려울 수 있습니다.",
    },
    {
      icon: "📱",
      title: "휴대폰은 세로로 보는 것이 좋아요",
      body: "스마트폰에서는 화면을 세로로 놓고 이용해 주세요. 가로로 돌리면 일부 내용이 잘 보이지 않을 수 있습니다.",
    },
    {
      icon: "◐",
      title: "선명한 화면을 켜 보세요",
      body: "글자와 버튼이 흐리게 보이면 아래 ‘선명한 화면’을 눌러 주세요. 배경을 어둡게 하고 글자를 더 뚜렷하게 보여 줍니다. 다시 누르면 기본 화면으로 돌아갑니다.",
    },
  ],
  steps: [
    {
      title: "회원가입",
      items: [
        "1단계에서 원하는 요금제를 고른 뒤 ‘다음’을 눌러 주세요.",
        "2단계에서 아이디·비밀번호·이메일을 입력하고 약관에 동의해 주세요.",
        "아래 ‘회원가입’ 버튼이 보이지 않으면, 위 내용을 조금만 위로 스크롤해 보세요.",
      ],
    },
    {
      title: "로그인",
      items: [
        "가입하신 아이디와 비밀번호를 입력해 주세요.",
        "카카오·네이버 로그인은 회원가입을 먼저 완료한 뒤 이용할 수 있습니다.",
      ],
    },
  ],
  contact: {
    title: "그래도 해결이 안 되나요?",
    body: "이용 중 불편한 점이 있으면 고객센터로 문의해 주세요. 빠르게 도와드리겠습니다.",
    email: "support@erum2026.co.kr",
    link: "/consultation",
    linkLabel: "이용 문의하기",
  },
};

export const ADMIN_DISPLAY_GUIDE_SECTIONS = [
  {
    id: "basics",
    title: "기본 원칙",
    rows: [
      ["기준 줌", "브라우저 100%"],
      ["높이 기준", "100dvh (모바일 주소창 변화 반영)"],
      ["스크롤", "페이지 전체 스크롤 없음 · 필요한 영역만 내부 스크롤"],
      ["대상 URL", "/login, /signup"],
      ["레이아웃", "좌 브랜드 패널 + 우 입력 패널 (AuthShell)"],
    ],
  },
  {
    id: "breakpoints",
    title: "화면 구간",
    rows: [
      ["≤767px", "모바일 · 1열 · 브랜드 패널 숨김"],
      ["768~1023px", "태블릿 · 2열 split (좌 32vw)"],
      ["1024~1199px", "데스크톱 · 2열 split (좌 28vw)"],
      ["≥1200px", "와이드 · 2열 split (좌 26vw)"],
    ],
  },
  {
    id: "layout",
    title: "구간별 레이아웃",
    rows: [
      ["모바일 (375~430px)", "폼만 전체 화면 · 좌우 16px 여백"],
      ["태블릿 (768~1024px)", "브랜드 + 폼 2열 · 회원가입 폼 최대 960px 중앙"],
      ["노트북 (1280~1440px)", "2열 split · 회원가입 폼 중앙 정렬"],
      ["와이드 (1920px+)", "2열 split · 회원가입 폼 중앙 정렬"],
    ],
  },
  {
    id: "height",
    title: "높이별 조정",
    rows: [
      ["≤760px", "회원가입 2단계 입력·버튼 축소"],
      ["≤720px", "좌측 브랜드 혜택 일부 숨김"],
      ["≤700px", "안내 문구 1줄로 축소"],
      ["≤640px", "좌측 혜택·설명 숨김"],
    ],
  },
  {
    id: "signup-step1",
    title: "회원가입 1단계 (요금제)",
    rows: [
      ["≥641px", "무료 1행 + 유료 3열"],
      ["≤640px", "요금제 카드 세로 1열"],
      ["스크롤", "카드 목록만 스크롤 · 다음 버튼 하단 고정"],
    ],
  },
  {
    id: "signup-step2",
    title: "회원가입 2단계 (계정정보)",
    rows: [
      ["≥901px", "입력 필드 3열"],
      ["641~900px", "입력 필드 2열"],
      ["≤640px", "입력 필드 1열"],
      ["버튼", "이전 + 회원가입 나란히 · 푸터 항상 노출"],
    ],
  },
];

export const ADMIN_DISPLAY_GUIDE_BROWSERS = [
  {
    name: "Chrome",
    platforms: "Windows / Android",
    sizes: "1920×1080, 1366×768, 360×780, 412×915",
    notes: "100dvh 정상. 회원가입 1단계는 요금제만 스크롤, 버튼 하단 고정.",
  },
  {
    name: "Safari",
    platforms: "iOS / macOS",
    sizes: "390×844, 375×667, 820×1180, 1440×900",
    notes: "safe-area-inset-bottom 적용. iOS 15.4+ 100dvh 지원.",
  },
  {
    name: "Edge",
    platforms: "Windows",
    sizes: "1920×1080, 1366×768",
    notes: "Chromium 기반으로 Chrome과 동일하게 확인.",
  },
  {
    name: "Firefox",
    platforms: "Windows / macOS / Android",
    sizes: "1920×1080, 1280×800",
    notes: "Firefox 94+ 100dvh 지원. 내부 스크롤바 숨김 처리.",
  },
  {
    name: "Samsung Internet",
    platforms: "Galaxy",
    sizes: "360×800, 412×915",
    notes: "Chrome/WebKit 계열과 동일하게 확인.",
  },
];

export const ADMIN_DISPLAY_GUIDE_QA = [
  "100% 줌에서 전체 화면 스크롤이 없는가",
  "좌·우 패널 사이에 크림색 틈이 없는가",
  "회원가입 폼 좌우 여백이 균등한가",
  "모바일에서 브랜드 패널이 숨겨지는가",
  "모바일에서 가로 스크롤이 없는가",
  "하단 버튼·로그인 링크가 잘리지 않는가",
  "노치·홈바 기기에서 하단 여백이 정상인가",
  "태블릿 768px 이상에서 2열 split이 유지되는가",
];

export const ADMIN_DISPLAY_GUIDE_PRIORITY = [
  { priority: "P0", browser: "Chrome Win", size: "1920×1080" },
  { priority: "P0", browser: "Safari iOS", size: "390×844" },
  { priority: "P0", browser: "Chrome Android", size: "412×915" },
  { priority: "P1", browser: "Safari iOS", size: "375×667" },
  { priority: "P1", browser: "Safari iPad", size: "820×1180" },
  { priority: "P1", browser: "Edge Win", size: "1366×768" },
  { priority: "P2", browser: "Firefox Win", size: "1280×800" },
];

export const ADMIN_DISPLAY_GUIDE_LIMITS = [
  "줌 125% 이상에서는 1화면 레이아웃이 깨질 수 있음 (100% 기준 설계)",
  "모바일 가로 모드는 세로 기준 최적화",
  "Internet Explorer 미지원",
  "회원가입 1단계 소형폰은 요금제 목록 내부 스크롤 필요",
];
