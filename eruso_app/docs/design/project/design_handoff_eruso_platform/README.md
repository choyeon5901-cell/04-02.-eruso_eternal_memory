# Handoff: 이루소 (eruso) — AI 기반 디지털 추모 서비스 플랫폼

> **이루소 (eruso)** · *eternal memory* · 영원의 기억
> 가족과 함께 모이는 디지털 추모의 자리

## 📌 v2 업데이트 (2025-06-29)

이번 개정에서 다음 항목이 반영되었습니다.

1. **실제 브랜드 로고 적용** (`design_system/assets/logo-iruso-personal.png` + `…-corporate.png`)
   - 개인 운영 단계에서는 `personal` 로고를 사용하고, **법인 전환 시 `corporate` 로고로 자동 교체**합니다.
   - 프로토타입에는 우하단 Tweaks 패널에서 두 로고를 토글할 수 있도록 노출했으며, 실제 구현에서는 *조직 설정* 또는 *환경 변수*로 선택하시면 됩니다.
   - 로고의 시안 액센트 색상(`#20BFEE`)이 `--eruso-cyan-*` 토큰으로 디자인 시스템에 추가되었습니다 (영혼의 빛 모티프).

2. **한국어 톤을 더 격조 있게 다듬었습니다.**
   - 헤로 카피: "잊지 않겠습니다 → **기억은 가장 오래된 사랑의 모습입니다**"
   - 서비스 섹션: "방법 → **마음을 영원에 두는 세 가지 방법**"
   - 네비게이션: "추모관 → **추모관 둘러보기 / 추모관 개설 / 방문 예약 / 나의 추모관**"
   - 카드 본문이 "~합니다" 어조에서 한 단계 더 정중한 "~ 주십시오 / 정성껏 빚어 드립니다 / 모셔 주세요"로 조정되었습니다.

3. **신규 화면 4개가 추가되었습니다.**
   - **회원가입 / 로그인** (`ScreenSignup.jsx`) — 좌측 브랜드 패널 + 우측 3단계 폼(약관 / 정보 / 본인인증) + 간편가입(카카오·네이버·Apple)
   - **가족 초대** (`ScreenInvite.jsx`) — 이메일/관계/권한 입력 폼 + 초대 멤버 리스트(수락/대기 상태 배지 + 권한 변경 드롭다운) + 권한 안내 + 7일 만료 공유 링크
   - **AI 결과 미리보기** (`ScreenAIPreview.jsx`) — 16:10 영상 프레임(텍스트 오버레이 + 양식 배지 + 재생 컨트롤 + 진행 타임라인) + 3가지 양식 변형 비교 + 콘텐츠 상세 정보 + 저장·공유 액션
   - **부스 결제** (`ScreenPayment.jsx`) — 예약자 정보 + 4가지 결제 수단(카드/계좌이체/카카오페이/네이버페이) + 카드 입력 필드 + 환불 정책 표 + 약관 동의 + sticky 결제 요약(다크 네이비 헤더 + 골드 최종 금액)

4. **화면 전환 경로 추가**
   - 추모관 개설 화면의 "AI 생성" → **AI 결과 미리보기** 로 진입
   - 프라이빗 부스 예약 시 "결제로 진행" → **부스 결제** 로 진입 (일반 방문 예약은 즉시 확정)
   - 대시보드 빠른 링크에 **가족 초대** 항목 추가

---

---

## Overview

eruso는 AI 기반 초개인화 디지털 추모 서비스 플랫폼입니다. 핵심 제품은 다음 4개 surface로 구성됩니다.

| Surface | 대상 | 핵심 화면 |
|---|---|---|
| **Web Platform** | 사용자(유가족/방문객) | 홈, 추모관 목록/상세, 템플릿 선택, AI 콘텐츠 생성, 메시지 작성, 대시보드, 예약 |
| **Mobile App** | 방문객/유가족 (iOS/Android) | 홈, 추모관 상세, 메시지 작성 |
| **Admin Panel** | 운영자 / Super Admin | 운영 대시보드, 추모관/예약/메시지/콘텐츠 관리 |
| **Public Memorial Page** | 비회원 일반 방문자 | 풀블리드 영정 + Life story + 추모록 + 사진첩 |

---

## About the Design Files

이 번들에 포함된 HTML/JSX 파일들은 **디자인 레퍼런스**입니다 — 의도된 룩앤필과 인터랙션을 보여주는 프로토타입이지, 그대로 프로덕션에 사용할 코드가 아닙니다.

**개발자의 작업**: 이 디자인을 **대상 코드베이스의 기존 환경**(예: Next.js + Tailwind, React + Emotion, Vue + Vuetify, Flutter, SwiftUI 등)에서 그 환경의 패턴과 라이브러리를 사용해 재구현하는 것입니다. 코드베이스가 아직 없다면, 프로젝트에 가장 적합한 프레임워크를 선택해 구현하면 됩니다.

**프로토타입은 React + Babel (CDN)**로 작성되어 빌드 단계 없이 브라우저에서 바로 실행됩니다 — 이는 디자인 검토를 빠르게 하기 위한 것이며, 프로덕션 빌드 시에는 적절한 번들러(Vite/webpack/Next.js 등)와 TypeScript를 사용하시기를 권장합니다.

---

## Fidelity

**High-fidelity (hifi)** — 모든 색상, 타이포그래피, 간격, 그림자, 라운드, 인터랙션이 최종 디자인 의도대로 명시되어 있습니다. 픽셀 정확도를 유지하여 코드베이스의 기존 컴포넌트 라이브러리(또는 신규 구축 시 직접 구현)를 사용해 충실히 재현해 주세요.

다만 일부는 의도된 미완성 영역입니다:
- **차트**: Admin 대시보드의 주간 방문 차트는 mock SVG입니다. Recharts / Chart.js / Visx 등 실제 차트 라이브러리로 교체하되, 동일한 골드(`#C7A65B`) 컬러 시스템을 유지하세요.
- **이미지**: 보케 배경 / 추모공원 / 4종 템플릿 이미지는 모두 AI 생성물입니다. **반드시 라이선스가 명확한 실제 사진 또는 클라이언트가 제공한 사진으로 교체**해야 합니다.
- **데이터**: 메시지, 통계, 예약 슬롯 등은 모두 mock 데이터입니다.

---

## Brand & Voice

### 브랜드 핵심 가치
- **존엄 (Dignity)** — 떠난 이를 향한 깊은 존중
- **평온 (Serenity)** — 슬픔을 따뜻하게 감싸는 공간
- **따뜻함 (Warmth)** — 차갑지 않은, 사람의 온기
- **영원 (Eternity)** — 시간을 초월하는 기억

### 톤 & 보이스 규칙

| 항목 | 규칙 |
|---|---|
| 어조 | 따뜻한 경어 — 모든 안내는 `~합니다 / ~드립니다 / ~해 주세요` |
| 명령형 | ❌ 금지 — "확인하세요" → ✅ "확인해 주세요" |
| 일반 이모지 | ❌ 금지 (😊🎉) — 추모 맥락 부적합 |
| 과장 카피 | ❌ 금지 — "최고", "최강", "혁신적" 등 |
| CTA 카피 | `메시지 남기기`, `추모하러 가기`, `AI로 만들기`, `예약하기` (구체 동사) |
| 한글 처리 | 자간 `-0.011em`, 줄간격 `1.65` |
| 추모록 자주 쓰는 키워드 | `사랑합니다`, `그리움`, `영원히`, `고맙습니다`, `보고싶습니다`, `잊지 않겠습니다` |

---

## Design Tokens (전체)

모든 토큰은 `design_system/colors_and_type.css`에 CSS 변수로 정의되어 있으며, 이름은 `--eruso-*` prefix를 사용합니다.

### Colors — Primary Navy
```
--eruso-navy-900: #1F3556   /* hero gradient deep */
--eruso-navy-800: #243F66
--eruso-navy-700: #304D73   /* ★ Primary brand navy */
--eruso-navy-600: #3D5A80
--eruso-navy-500: #4A6B96
--eruso-navy-300: #8FA4C1
--eruso-navy-100: #DCE5F3
--eruso-navy-50:  #E8EDF2
```

### Colors — Warm Gold (Accent / CTA)
```
--eruso-gold-700: #A88845
--eruso-gold-600: #C7A65B   /* ★ Primary CTA gold */
--eruso-gold-500: #C9A961
--eruso-gold-400: #D4B97A
--eruso-gold-200: #E8D9B0
--eruso-gold-100: #F3E9CE
```

### Colors — Neutrals
```
/* Warm Cream */
--eruso-cream-50:  #FAF8F5   /* ★ Default app bg (warm) */
--eruso-cream-100: #F5F1E8
--eruso-cream-200: #F4EFE7
--eruso-paper:     #F7F5F2

/* Cool Fog */
--eruso-fog:       #E8EDF2   /* AI/admin bg (cool) */
--eruso-mist:      #F1F4F8
```

### Colors — Spiritual Accents
```
--eruso-lavender-500: #A68EC7   /* ★ Memorial message active chip */
--eruso-lavender-300: #C8B8DC
--eruso-lavender-100: #EDE6F4
--eruso-sage-500:    #8BA888    /* 가든 템플릿 */
--eruso-rose-500:    #C9A0A0
```

### Colors — Ink (Text)
```
--eruso-ink-900: #1F2937   /* Primary text */
--eruso-ink-700: #3A3A3A   /* Body strong */
--eruso-ink-600: #4B5563   /* Secondary text */
--eruso-ink-500: #6B7280   /* Tertiary */
--eruso-ink-400: #9CA3AF   /* Disabled / caption */
--eruso-ink-300: #D1D5DB   /* Border */
--eruso-ink-200: #E5E7EB   /* Soft border */
--eruso-ink-100: #F3F4F6   /* Inset bg */
```

### Colors — Semantic
```
--eruso-success: #6B9B7A
--eruso-warning: #D4A24C
--eruso-danger:  #C25450
--eruso-info:    #4A6B96
```

### Glass System
```css
.eruso-glass {
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(20px) saturate(140%);
  -webkit-backdrop-filter: blur(20px) saturate(140%);
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow:
    0 8px 24px rgba(31, 53, 86, 0.10),
    inset 0 1px 0 rgba(255, 255, 255, 0.5);  /* 항상 inset 하이라이트 동반 */
}
```

### Spacing Scale (4px base)
```
4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 · 80 · 96
```

### Border Radius
```
xs: 4px · sm: 8px · md: 12px · lg: 16px ★ · xl: 24px · 2xl: 32px · full: 999px
```
**카드 기본은 `lg(16px)`. 큰 모달/시트는 `xl(24px)`. Pill 버튼은 `full`.**

### Shadows (부드러운 다단계)
```
xs:    0 1px 2px rgba(31,53,86,0.04)
sm:    0 2px 8px rgba(31,53,86,0.06)
md ★:  0 6px 18px rgba(31,53,86,0.08), 0 1px 2px rgba(31,53,86,0.04)
lg:    0 12px 32px rgba(31,53,86,0.10), 0 2px 6px rgba(31,53,86,0.05)
xl:    0 24px 56px rgba(31,53,86,0.14), 0 4px 12px rgba(31,53,86,0.06)
glass: 0 8px 24px rgba(31,53,86,0.10), inset 0 1px 0 rgba(255,255,255,0.5)
gold:  0 4px 16px rgba(199,166,91,0.28)   /* Primary CTA만 */
```

### Typography Scale
| 토큰 | font-size / line-height / weight | letter-spacing | 용도 |
|---|---|---|---|
| Display 1 | 56 / 1.15 / 700 | -0.022em | Hero |
| Display 2 | 44 / 1.2 / 700 | -0.02em | Section hero |
| H1 | 36 / 1.25 / 700 | -0.018em | Page title |
| H2 | 28 / 1.3 / 600 | -0.014em | Section heading |
| H3 | 22 / 1.35 / 600 | -0.012em | Subsection |
| H4 | 18 / 1.4 / 600 | -0.01em | Card title |
| Body LG | 17 / 1.65 / 400 | -0.011em | Hero subtitle |
| Body | 15 / 1.65 / 400 | -0.011em | ★ 본문 기본 |
| Body SM | 14 / 1.6 / 400 | — | Dense list |
| Caption | 12 / 1.5 / 400 | — | Meta info |
| Label | 13 / 1.4 / 500 | — | Form label |
| Button | 15 / 1 / 500 | -0.008em | CTA |
| Overline | 11 / 1.2 / 500 | **+0.18em** UPPER | 골드 컬러 라벨 |

### Signature Decorations
```css
/* 골드 그라데이션 디바이더 - 시그니처 요소 */
.eruso-divider-gold {
  height: 1px;
  background: linear-gradient(90deg, transparent, #C7A65B 50%, transparent);
}

/* 히어로 네이비 그라데이션 */
background: linear-gradient(135deg, #1F3556 0%, #2C4A6B 60%, #3D5A80 100%);
```

---

## Typography

- **Pretendard Variable** (https://github.com/orioncactus/pretendard) — 한글 최적화 가변 산세리프
- 폰트 파일: `design_system/fonts/PretendardVariable.woff2`
- Fallback stack: `-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif`
- 한글 본문에는 항상 `letter-spacing: -0.011em` + `line-height: 1.65` 적용
- 본문 강조 / 추모 메시지에는 `Pretendard, serif` fallback을 명시해 약한 세리프 느낌을 유도하는 경우가 있음 (예: 메시지 작성 textarea)

---

## Iconography

- **Phosphor Icons** (https://phosphoricons.com)
- CDN:
  ```html
  <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css">
  <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/light/style.css">
  <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/bold/style.css">
  <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/style.css">
  ```
- **기본 weight: `light`** (얇고 우아한 느낌이 브랜드와 맞음). 헤더 액션 / 카드 아이콘 모두 light.
- 강조 상태(체크, 재생 버튼 등)에만 `fill`을 사용
- 색상: 본문은 `--eruso-ink-700`, 활성/액션은 `--eruso-navy-700` 또는 `--eruso-gold-600`

### 자주 쓰이는 아이콘
| 의미 | 아이콘 ID |
|---|---|
| 추모 | `ph-flower`, `ph-candle` |
| 메시지 | `ph-pencil-line`, `ph-chat-circle-text` |
| 사진/앨범 | `ph-images`, `ph-frame-corners` |
| 일정/예약 | `ph-calendar`, `ph-clock` |
| AI | `ph-sparkle`, `ph-magic-wand` |
| 가족 | `ph-users-three`, `ph-heart` |
| 공유 | `ph-share-network`, `ph-paper-plane-tilt` |
| 음성 | `ph-microphone` |

대체 사용 금지:
- ❌ 직접 SVG를 그려 비슷한 아이콘 흉내내기
- ❌ 이모지로 대체
- ❌ 한 화면 내 weight 무의미하게 혼용

---

## Screens / Views

### W-1. 메인 홈 (`ScreenHome.jsx`)
**Purpose**: 비회원/회원 모두 접근하는 랜딩. 브랜드 전달 + 서비스 소개 + 추모관 탐색 진입점.

**Layout** (1440px 기준)
- Hero 섹션: 88px 상하 패딩, 다크 네이비 그라데이션 배경 + 보케 사진 18% screen blend
- 3 Feature 카드 섹션: 80px 패딩, `repeat(3, 1fr) gap-24`
- 추천 추모관: 80px 패딩, `repeat(4, 1fr) gap-20`
- 최종 CTA: 88px 패딩, 추모공원 배경 + 다크 오버레이
- Footer

**Components**
- **Hero Title**: `font: 700 56px/1.2 Pretendard`, `letter-spacing: -0.024em`, color `#F5F1E8`, max-width 760px
- **Overline**: 11px / +0.22em / UPPER / `#C9A961` (Hero 위 / `#A88845` (라이트 배경)
- **Primary CTA**: gold (`#C7A65B`) + sparkle 아이콘 + `shadow-gold`
- **Secondary CTA**: glass ghost on hero (`rgba(255,255,255,0.08)` + `1px solid rgba(245,241,232,0.32)`)
- **Feature Card**: white, radius 16, padding 32, `shadow-md`. 아이콘 박스 56×56 `rgba(199,166,91,0.12)` 골드 그라데이션
- **Memorial Card**: 4:3 이미지 + 18px 패딩, 우측 상단 템플릿 태그 badge (rgba(255,255,255,0.92))

**Interactions**
- CTA hover: `translateY(-1px)` + 골드 톤 다운 (`#A88845`)
- Card hover: `shadow-md → shadow-lg` (180ms ease)
- 카드 클릭 → 추모관 상세 (`memorial-detail`)

---

### W-2. 공개 추모관 목록 (`ScreenMemorials.jsx`)
**Purpose**: 가족이 공개한 추모관을 검색/필터링하여 탐색.

**Layout** (1440px 기준)
- 64px 상단 패딩
- 검색바(flex 1) + 정렬 셀렉트
- 필터 칩 (전체 / 클래식 / 모던 / 가든 / 미니멀)
- 추모관 그리드: `repeat(4, 1fr) gap-20`

**Components**
- **Search input**: 14px / padding 14px (좌 42 with 돋보기 아이콘) / radius 10 / border `#E5E7EB`
- **Filter chip**: pill (radius 999), active = `#A68EC7` + white text + `shadow-md`
- **Memorial card**:
  - 4:3 cover image
  - 좌상단 absolute 템플릿 badge: `rgba(255,255,255,0.92)`, 5px 9px padding, gold text
  - padding 18, 이름(600/16) + 소천일(400/12 #6B7280) + 통계 라인(눈/말풍선 아이콘 + 숫자)

**Sorting**: 최근 방문순 / 최신 등록순 / 메시지 많은 순

---

### W-3. 공개 추모관 상세 (`ScreenMemorialDetail.jsx`)
**Purpose**: 한 추모관의 모든 정보(영정/소천/통계/추모록/사진/AI영상/삶의 이야기) 노출.

**Layout**
- 320px 높이 어두운 히어로 (블러된 템플릿 이미지)
- `-100px margin-top`으로 히어로 위에 겹치는 프로필 카드 (white radius 16 padding 36)
  - 좌: 160×200 영정 사진 (radius 12, 진한 shadow)
  - 중: 이름 + 생몰 + 골드 디바이더 + 좌우명 인용문
  - 우: 메시지/공유 CTA + 방문 통계
- 탭 라인 (추모록 / 사진첩 / AI 콘텐츠 / 삶의 이야기) — 활성 탭은 골드 언더라인 (2px)
- 탭별 콘텐츠

**Components**
- **Message Card** (추모록 탭): `repeat(2, 1fr) gap-16`, 22px padding
  - 36×36 아바타 (색상 6종 로테이션: `#A68EC7`, `#8BA888`, `#C9A0A0`, `#C9A961`, `#4A6B96`, `#D4A24C`)
  - 메시지 본문은 `Pretendard, serif` 14/1.7
- **Photo Tab**: `repeat(4, 1fr) gap-12`, 1:1 aspect, radius 12
- **Video Tab**: `repeat(2, 1fr) gap-16`, 16:9 with play overlay (44px white circle + navy fill icon)
- **Life Tab**: max-width 720 centered, serif 16/1.85, 골드 디바이더로 구분

---

### W-4. 템플릿 선택 (`ScreenTemplates.jsx`)
**Purpose**: 추모관 생성 시 4가지 비주얼 스타일 중 선택.

**Layout**
- 64px 상단 패딩, 중앙 정렬 헤더
- `repeat(4, 1fr) gap-24` 카드 그리드
- 하단 sticky 요약 바 (선택한 템플릿 표시 + 이전/다음 CTA)

**Templates (4종, 각각 고유 색상 액센트)**
| ID | 이름 | 부제 | 액센트 색 |
|---|---|---|---|
| classic | 클래식 | 세피아 톤의 격조 | `#A88845` |
| modern | 모던 | 미니멀한 흑백의 현대성 | `#1F3556` |
| garden | 가든 | 수채화 보태니컬의 위로 | `#8BA888` |
| minimal | 미니멀 | 여백과 선의 평온 | `#6B7280` |

**Components**
- **Template Card**: 3:4 cover image + 20px padding
  - 선택 상태: 2px 액센트 보더 + `translateY(-4px)` + `shadow-lg`
  - 우상단 28px 체크 원 (액센트 배경 + fill check)
  - 카드 하단: 이름 / 부제 / 3개 태그 칩 (`#F5F1E8` bg, `#6B7280` text)

**Animation**: 카드 전환 `transform/box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1)` (ease-out-expo)

---

### W-5. AI 추모 콘텐츠 생성 (`ScreenAI.jsx`)
**Purpose**: 사진 + 문구 + 스타일 입력 후 AI가 추모 영상/이미지 생성.

**Layout**
- White header (24px padding) + Stepper bar (4단계)
- Cool fog 배경 (`#E8EDF2`)
- `repeat(3, 1fr) gap-24` 3 카드

**Stepper**
- 4단계: 사진 업로드 / 문구 작성 / 스타일 선택 / 생성 완료
- 완료된 단계: 네이비 원 + fill check
- 현재 단계: 골드 원 + `0 0 0 4px rgba(199,166,91,0.18)` glow
- 미진행 단계: white 원 + gray border + 회색 숫자
- 연결 바: 완료는 네이비, 미완료는 회색

**3 Cards**
1. **사진 업로드**: 점선 dropzone (2px dashed `rgba(48,77,115,0.18)`) + 크림 배경 + 클라우드 아이콘. 하단 4개 썸네일 (이미 업로드된 3 + add slot)
2. **문구 작성** (currently active, 골드 보더 2px): textarea + 추천 표현 라벤더 칩
3. **스타일 선택**: 2×2 그리드, 선택한 카드는 골드 보더 + 우상단 골드 체크

**CTA**
- 헤더 우측: 취소 ghost + AI 생성 navy button (sparkle 아이콘)

---

### W-6. 추모 메시지 작성 (`ScreenMessage.jsx`)
**Purpose**: 추모관에 따뜻한 메시지 남기기. **가장 감성적인 화면 — 보케 배경 + 글래스 카드**.

**Layout**
- 풀스크린 배경: `linear-gradient(rgba(31,53,86,0.65), rgba(31,53,86,0.85)), url(bg-bokeh-candles.jpg) center/cover fixed`
- 64px 패딩, max-width 960 centered
- 헤더 (overline + h1 + 골드 디바이더 + 부제) — 모두 크림 색상 (`#F5F1E8`)
- Glass Card: `rgba(255,255,255,0.82)` + `blur(20px) saturate(140%)` + 32px 패딩
  - `grid-template-columns: 1fr 280px gap-32`

**Left (composer)**
- 키워드 칩 (4개) — active = 라벤더
- Textarea: 220px min-height, 16/1.7 Pretendard serif, `rgba(255,255,255,0.65)` 배경, padding 20/22
- 하단: 음성 아이콘 버튼 + 글자수 표시 (`{n} / 500`)
- CTAs: 등록하기 (gold, flex 1) / 임시 저장 (ghost, flex 1) / 취소 (text)

**Right (recommendation panel)**
- 좌측에 `border-left: 1px solid rgba(31,53,86,0.08)` + 28px padding-left
- 8개 추천 표현 버튼 (세로 스택)
  - 활성 = 라벤더 텍스트 + `rgba(166,142,199,0.14)` 배경 + 라벤더 보더
- 골드 디바이더 + 안내 문구 (info 아이콘)

---

### W-7. 추모관 대시보드 (`ScreenDashboard.jsx`)
**Purpose**: 가족이 자신의 추모관을 관리하는 대시보드. 일정/추모록/고인 정보/사진첩/링크 등 위젯.

**Layout**
- Hero Banner: 260px, 네이비 그라데이션 + 추모공원 배경, 90×90 영정 원형 + 이름/생몰 + 공유/편집 CTA
- White Tab Bar: 6 탭 (홈/추모 일정/고인 정보/추모록/사진첩/설정), 활성 탭은 골드 언더라인
- 위젯 그리드: `repeat(3, 1fr) gap-20`
  - 사진첩 위젯은 `grid-column: span 2`

**Widgets**
1. **추모 일정**: 날짜+제목+시간 리스트 (3개), 각 행은 `#FAF8F5` 배경 12px padding
2. **추모록 미리보기** (badge 248): 메시지 2개 + 메시지 남기기 ghost CTA
3. **고인 정보**: key-value 리스트 (생년월일, 소천일, 고향, 좋아하시던 것, 좌우명)
4. **최근 사진첩** (badge 32, span 2): `repeat(6, 1fr) gap-8` 1:1 썸네일
5. **빠른 링크**: 4개 액션 행 (AI 콘텐츠 / 방문 예약 / 공유 / 설정)

**WidgetHeader**
- 아이콘(light, navy) + 제목(600/15) + 우측 badge(rgba(199,166,91,0.12) 골드)
- 14px padding-bottom + 1px navy/.06 border-bottom

---

### W-8. 예약 / 부스 예약 (`ScreenReservation.jsx`)
**Purpose**: 방문 일정 또는 프라이빗 부스 예약.

**Layout**
- 60px 패딩, max-width 1200 centered
- Type selector: 2개 라지 버튼 (일반 방문 / 프라이빗 부스), 활성은 골드 2px 보더 + lift shadow
- `grid-template-columns: 1fr 360px gap-24`
  - 좌: 캘린더 카드 (32px padding) + 시간 그리드 (5열)
  - 우: 부스 타입 카드(부스 예약 시) + 예약 요약 카드

**Calendar**
- 월 네비게이션 (좌우 화살표)
- 7×N 일자 그리드 (1:1 aspect)
- 상태: 과거(회색) / 미선택(크림 배경) / 선택(네이비 배경 white 텍스트)
- 슬롯 있는 날은 하단에 4px 골드 점

**Time Picker**: `repeat(5, 1fr) gap-8`, 8개 시간 옵션. 선택 시 골드 보더 + `rgba(199,166,91,0.08)` 배경

**Booth Types** (when kind === 'booth')
| ID | 이름 | 가격 | 옵션 |
|---|---|---|---|
| private | 프라이빗 | 50,000원 | 4인 · 90분 |
| family | 패밀리 | 80,000원 | 8인 · 120분 |
| large | 라지 | 120,000원 | 12인 · 120분 |

---

### M-1 ~ M-3. 모바일 화면들 (`ui_kits/mobile/`)
390×780 iOS frame 안에서 동작:
- **MobileHome.jsx**: 네이비 히어로 + 4 빠른 액션 그리드 (-16 negative margin 카드) + 최근 추모관 리스트 + 부스 CTA 카드
- **MobileMessage.jsx**: 풀스크린 보케 배경 + 글래스 시트 (radius 20, 22 padding)
- **MobileMemorial.jsx**: 260 히어로 → -50 margin 프로필 카드 → 3컬럼 통계 → segmented 탭 → 4종 탭 콘텐츠 → fixed 골드 pill CTA

---

### A-1. 관리자 대시보드 (`AdminDashboard.jsx`)
**Purpose**: 운영자가 추모관/예약/메시지/콘텐츠/사용자 등을 관리.

**Layout**
- 240px 좌측 사이드바 (Navy 900 배경, 크림 텍스트, 골드 활성 인디케이터)
- 우측 메인: 32px 패딩
  - 메트릭 4 카드 (`repeat(4, 1fr) gap-16`)
  - 메인 그리드: `2fr 1fr` (차트 + 처리 대기)
  - 추모관 테이블

**Sidebar Items** (with optional red badge)
- 대시보드 / 추모관 관리 / 사용자 관리 / 예약 관리(12) / 메시지 승인(3) / 콘텐츠 관리 / 문의 관리 / 통계 / 설정

**Metric Cards**: 40px 색상 아이콘 박스 (각각 다른 액센트 — navy/lavender/warning/sage) + 큰 숫자 (700/28) + 변화량(녹색 +)

**Table**: 4 추모관 행, 상태 배지(공개/검토 중/비공개) — 각각 sage/warning/gray 톤

---

### P-1. 공개 추모관 페이지 (`PublicMemorial.jsx`)
**Purpose**: 비회원도 볼 수 있는 SEO-friendly 정적 페이지. 가장 브랜드를 강하게 노출.

**Layout**
- Sticky glass header (로고 + 공유 + 메시지 CTA)
- 560px 풀블리드 히어로 (추모공원 배경 + 그라데이션 오버레이) — 64px hero title
- 80px 패딩 Life Story (max-width 920 centered, serif 17/1.85)
- 통계 바 카드 (4 division, 큰 숫자 + 작은 단위)
- 추모록 6 카드 (`repeat(3, 1fr) gap-16`)
- 사진 모자이크 (불규칙 그리드, 첫 카드는 span 2)
- CTA 섹션 (보케 배경)
- Dark Navy 풋터

---

## Interactions & Behavior

### 글로벌 인터랙션 규칙
- **Easing**: 일반 `cubic-bezier(0.4, 0, 0.2, 1)`, 감성 화면(메시지/템플릿)은 `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out-expo)
- **Duration**: 일반 180ms, 강조 280ms, 페이지 트랜지션 420ms
- **Hover**: 버튼은 `translateY(-1px)` + 색상 8% 톤다운; 카드는 shadow 한 단계 상승
- **Active/Press**: `translateY(0)` 복귀 + 살짝 더 진한 색
- **Bounce / spring**: ❌ 금지 (추모 맥락 부적합)
- **Loading**: 스피너 대신 부드러운 펄스 또는 shimmer
- **Page entry**: `fade-in + translateY(8px)` 280ms

### 네비게이션 플로우 (Web Platform 기준)
```
홈 ──┬──→ 공개 추모관 목록 ──→ 공개 추모관 상세 ──┬──→ 메시지 작성
     │                                              ├──→ AI 콘텐츠 생성 (회원만)
     │                                              └──→ 예약
     ├──→ 템플릿 선택 ──→ AI 콘텐츠 생성 ──→ 대시보드
     ├──→ 예약
     └──→ 대시보드(내 추모관)
```

### State Persistence
- 현재 화면(라우트)을 `localStorage["eruso-screen"]`에 저장하여 새로고침에도 유지
- 프로덕션에서는 실제 라우터(Next.js / React Router / Vue Router) 사용 권장

### 폼 검증
- 메시지 작성: 최대 500자 (실시간 카운터)
- 메시지 등록 후 → "가족 검토 후 추모록에 공개됩니다" 안내
- 음성 입력: 브라우저 SpeechRecognition API 활용 가능

### 반응형
- Desktop: 1440px 디자인, max-width 1200 콘텐츠
- Tablet: 1024px 12-column
- Mobile: 390px 4-column, 좌우 16 패딩
- 본 프로토타입은 데스크탑 1440 / 모바일 390에 최적화 — 태블릿 디자인은 별도 정의 필요

---

## State Management

### 핵심 상태 (예시 — 실제 백엔드에 맞춰 조정)

```typescript
// User
type User = { id, name, email, role: 'visitor' | 'family' | 'admin' };

// Memorial
type Memorial = {
  id, deceasedName, birthDate, passDate, hometown, motto,
  template: 'classic' | 'modern' | 'garden' | 'minimal',
  isPublic, family: User[], photos: string[], schedule: Event[],
  stats: { visits, messages, photos, aiContents }
};

// Message
type Message = {
  id, memorialId, authorName, content, keywords: string[],
  voice: boolean, status: 'draft' | 'pending' | 'approved' | 'hidden',
  createdAt
};

// Reservation
type Reservation = {
  id, memorialId, userId, kind: 'visit' | 'booth',
  date, time, partySize,
  boothType?: 'private' | 'family' | 'large',
  status: 'pending' | 'confirmed' | 'cancelled', amount?: number
};

// AIContent
type AIContent = {
  id, memorialId, photos: string[], text: string,
  style: 'classic' | 'modern' | 'garden' | 'minimal',
  status: 'processing' | 'completed' | 'failed', resultUrl?: string
};
```

### API 엔드포인트 (IA 문서 기준 권장 구조)
- `GET /api/web/home` — 홈 데이터
- `GET /api/memorials?filter=&sort=` — 공개 추모관 목록
- `GET /api/memorials/{id}` — 추모관 상세
- `POST /api/messages` / `POST /api/messages/draft` — 메시지 작성/저장
- `POST /api/ai/content-pack` — AI 콘텐츠 생성
- `GET /api/templates` / `POST /api/templates/apply` — 템플릿
- `POST /api/reservations` / `POST /api/booth-reservations`
- `GET /api/my/profile`, `GET /api/my/reservations`, `GET /api/my/messages`, `GET /api/my/contents`
- `GET /api/admin/dashboard`, `GET /api/admin/memorials`, `GET /api/admin/reservations`, `GET /api/admin/messages`

자세한 화면-API 매핑은 별도 IA 문서(`추모관_통합_IA_사이트맵_마스터.md`)를 참고.

---

## Assets

이 번들에 직접 포함되지 않은 대형 바이너리 자산들 — 별도 디자인 시스템 폴더에 있습니다.

### Logos
**✦ 실제 이루소 브랜드 로고** (PNG, 투명 배경)
- `design_system/assets/logo-iruso-personal.png` — **개인 운영용** "이루소" 로고 (1024×960)
- `design_system/assets/logo-iruso-corporate.png` — **법인용** "(주)이루소" 로고 (1024×658)

로고 구성:
- 회색 톤의 기하학적 마크 (꺾인 라인 — 추모와 기억의 흐름)
- 시안색 원형 액센트 (`#20BFEE`) — 영혼의 빛
- 한글 워드마크: "이루소" / "(주)이루소"

운영 단계별 사용:
- **개인 (초기/현재)** → `personal` 로고
- **법인 전환 후** → `corporate` 로고

구현 시: 환경 변수 `ENTITY_TYPE=personal | corporate` 또는 어드민 *조직 설정*에서 토글하고, 모든 nav/footer/이메일 템플릿에 동일 로직 적용.

**(이전 버전 SVG 로고는 v2에서 제거되었습니다.)**

### Backgrounds & Imagery (AI 생성 — 교체 필요)
- `design_system/assets/bg-bokeh-candles.jpg` — 메시지 작성 시그니처 배경 (촛불 보케)
- `design_system/assets/bg-memorial-park.jpg` — 히어로/풀블리드용 (추모공원)
- `design_system/assets/chrysanthemum.jpg` — 흰 국화 (감성 컷, 영정 placeholder)
- `design_system/assets/template-classic.jpg` — 클래식 템플릿 썸네일
- `design_system/assets/template-modern.jpg` — 모던 템플릿 썸네일
- `design_system/assets/template-garden.jpg` — 가든 템플릿 썸네일
- `design_system/assets/template-minimal.jpg` — 미니멀 템플릿 썸네일

**⚠️ 모든 사진은 AI 생성물입니다. 실제 운영 전에 라이선스가 명확한 사진 또는 클라이언트 제공 사진으로 교체하세요.**

### Fonts
- `design_system/fonts/PretendardVariable.woff2` — 메인 한글 폰트 (가변)
- 라이선스: SIL Open Font License 1.1 — 상업적 사용 자유

### Icons
- Phosphor Icons (CDN) — 별도 다운로드 불필요, MIT 라이선스

---

## Files

이 핸드오프 번들에는 다음 파일들이 포함되어 있습니다.

```
design_handoff_eruso_platform/
├─ README.md                          ← 이 문서
├─ design_system/
│   ├─ colors_and_type.css            ← 모든 디자인 토큰 (CSS 변수)
│   ├─ assets/                        ← 이루소 로고(개인/법인) + 배경/이미지
│   └─ fonts/PretendardVariable.woff2
│
├─ web_platform/                      ← 메인 사용자 웹 (12 화면)
│   ├─ index.html                     ← 진입점 + 라우팅 로직 + 로고모드 토글
│   ├─ EruShared.jsx                  ← 공통 컴포넌트 (IrusoLogo, Nav, Footer …)
│   ├─ ScreenHome.jsx
│   ├─ ScreenMemorials.jsx
│   ├─ ScreenMemorialDetail.jsx
│   ├─ ScreenTemplates.jsx
│   ├─ ScreenAI.jsx
│   ├─ ScreenAIPreview.jsx            ★ NEW
│   ├─ ScreenMessage.jsx
│   ├─ ScreenDashboard.jsx
│   ├─ ScreenReservation.jsx
│   ├─ ScreenPayment.jsx              ★ NEW
│   ├─ ScreenSignup.jsx               ★ NEW
│   └─ ScreenInvite.jsx               ★ NEW
│
├─ mobile_app/                        ← iOS 프레임 + 3 화면
│   ├─ index.html
│   ├─ ios_frame.jsx                  ← 디바이스 베젤
│   ├─ MobileHome.jsx
│   ├─ MobileMessage.jsx
│   └─ MobileMemorial.jsx
│
├─ admin_panel/
│   ├─ index.html
│   └─ AdminDashboard.jsx
│
└─ public_memorial/
    ├─ index.html
    └─ PublicMemorial.jsx
```

### 실행 방법
1. 폴더를 다운로드/압축 해제
2. 정적 서버로 폴더 루트 실행 (예: `npx serve .` 또는 `python -m http.server 8000`)
3. `web_platform/index.html`을 열어 메인 프로토타입 확인
4. 다른 surface는 각각 `mobile_app/index.html`, `admin_panel/index.html`, `public_memorial/index.html`로 진입

> CSS와 자산은 `../../design_system/`로 상대 경로 참조하므로 폴더 구조를 유지해 주세요.

---

## 구현 권장사항

### Framework 선택 가이드
- **Next.js + TypeScript + Tailwind CSS** (권장): SEO 중요한 공개 추모관 페이지 / SSR / 라우팅 / 이미지 최적화 한 번에 해결
- **React + Vite + Emotion/Styled Components**: SPA 위주이고 SEO가 중요하지 않다면
- **React Native / Flutter**: 모바일 앱 별도 구현 시
- **Vue 3 / Nuxt**: 팀이 Vue 친숙도 높을 경우

### CSS 토큰 → Tailwind 변환 예시
`tailwind.config.js`에서:
```js
theme: {
  extend: {
    colors: {
      'eruso-navy': { 50:'#E8EDF2', 100:'#DCE5F3', 300:'#8FA4C1', 500:'#4A6B96', 600:'#3D5A80', 700:'#304D73', 800:'#243F66', 900:'#1F3556' },
      'eruso-gold': { 100:'#F3E9CE', 200:'#E8D9B0', 400:'#D4B97A', 500:'#C9A961', 600:'#C7A65B', 700:'#A88845' },
      'eruso-lavender': { 100:'#EDE6F4', 300:'#C8B8DC', 500:'#A68EC7' },
      'eruso-sage': '#8BA888',
      'eruso-cream': { 50:'#FAF8F5', 100:'#F5F1E8', 200:'#F4EFE7' },
      'eruso-paper': '#F7F5F2',
      'eruso-fog': '#E8EDF2',
      'eruso-mist': '#F1F4F8',
    },
    boxShadow: {
      'eruso-md': '0 6px 18px rgba(31,53,86,0.08), 0 1px 2px rgba(31,53,86,0.04)',
      'eruso-glass': '0 8px 24px rgba(31,53,86,0.10), inset 0 1px 0 rgba(255,255,255,0.5)',
      'eruso-gold': '0 4px 16px rgba(199,166,91,0.28)',
    },
    fontFamily: {
      sans: ['Pretendard', 'system-ui', 'sans-serif'],
    },
  },
}
```

### 컴포넌트 라이브러리 권장
- **shadcn/ui** (Tailwind 기반): Button / Card / Dialog / Tabs 등 — eruso 토큰으로 themed
- **Radix UI** primitives: 접근성 보장된 unstyled 컴포넌트
- **Phosphor React** (`@phosphor-icons/react`): 아이콘 — light weight 기본

### Accessibility 체크리스트
- 모든 인터랙티브 요소 최소 44×44px hit area
- 명도 대비: 본문 텍스트 ≥ 4.5:1, 큰 텍스트 ≥ 3:1 — 이미 토큰이 충족 (`#1F2937` on `#FAF8F5` = 14.4:1)
- 키보드 네비게이션 (Tab/Shift+Tab, Enter, Esc)
- ARIA labels for icon-only buttons
- 메시지 작성 textarea에 명확한 `<label>` 연결
- 색상에만 의존한 상태 표현 금지 — 배지에 `●` + 텍스트 함께 사용 (이미 적용됨)

### Performance 권장
- 이미지: Next.js Image 또는 lazy-loading + WebP/AVIF
- 폰트: woff2 + `font-display: swap` (이미 적용됨) + preload critical weight
- 보케 배경은 큰 파일 — `<picture>` 또는 viewport별 다른 사이즈 제공
- AI 콘텐츠 생성 같은 비동기 작업은 SSE/WebSocket으로 진행 상태 표시

---

## 함께 검토하면 좋을 것들

1. **민감 정보 처리**: 고인의 생년월일, 사진, 가족 관계는 PII입니다. GDPR/개인정보보호법 준수, 가족 동의 절차, 비공개 옵션 필수.
2. **콘텐츠 모더레이션**: 메시지/사진 업로드 시 부적절 콘텐츠 자동 필터링 + 가족 검토 큐
3. **결제**: 부스 예약은 결제 게이트웨이 연동 필요 (PortOne / 토스페이먼츠 등)
4. **AI 모델**: AI 콘텐츠 생성은 영상/이미지 생성 API 필요 (Stable Diffusion / Runway / 자체 모델)
5. **다국어**: 현재 한국어 only. 영어/중국어 등 i18n 고려 시 `react-i18next` 또는 Next.js i18n routing
6. **푸시 알림**: 모바일 앱에서 49재/백일 등 추모 일정 리마인더 — FCM/APNs

---

질문/이슈가 있으시면 디자인 시스템 폴더의 `README.md`와 `SKILL.md`를 함께 참조하시고, 추가 가이드가 필요하면 디자이너에게 문의해 주세요.
