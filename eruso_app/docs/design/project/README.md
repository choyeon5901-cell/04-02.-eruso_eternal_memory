# eruso Design System

> **eruso** — *eternal memory* · 영원의 기억
> AI 기반 초개인화 디지털 추모 서비스 플랫폼을 위한 디자인 시스템

---

## 1. 브랜드 컨셉

`eruso`는 "eternal" + "memory(逝)"에서 유래한 브랜드명으로,
사랑하는 사람을 기억하고 추모하는 모든 순간이 디지털 공간에서 영원히 이어지도록 돕습니다.

### 핵심 가치
- **존엄 (Dignity)** — 떠난 이를 향한 깊은 존중
- **평온 (Serenity)** — 슬픔을 따뜻하게 감싸는 공간
- **따뜻함 (Warmth)** — 차갑지 않은, 사람의 온기
- **영원 (Eternity)** — 시간을 초월하는 기억

### 디자인 철학: 감성적 미니멀리즘
- 필요하지 않은 것은 모두 비운다 — **여백이 곧 위로**
- 글래스모피즘으로 *깊이감*과 *부드러움*을 동시에
- 네이비의 깊이 × 골드의 따뜻함 × 크림의 부드러움
- 차가운 효율이 아닌, **사람 곁에 머무르는** 인터페이스

---

## 2. 출처 자료

이 디자인 시스템은 사용자가 제공한 다음 문서들을 기반으로 구축되었습니다.

| 파일 | 내용 |
|---|---|
| `00_추모관_Figma_와이어프레임_마스터.md` | 4개 핵심 화면 (AI 콘텐츠 생성 / 메시지 작성 / 대시보드 / 템플릿 선택) |
| `추모관_통합_IA_사이트맵_마스터.md` | 모바일/웹/관리자/CMS 통합 정보구조 |
| `현대적이고 감성적인 추모관 컨셉.md` | 4개 화면의 비주얼 디렉션 |
| `화면별 컴포넌트 목록 + UI 명세서 표.md` | 공통 컴포넌트 명세 (참고용) |

> 와이어프레임에서 정의된 토큰(Navy `#304D73`, Gold `#C7A65B`, Lavender `#A68EC7`, Cream `#F5F1E8`)을 모두 시스템에 통합 반영했습니다.

---

## 3. 콘텐츠 파운데이션 (Voice & Tone)

### 톤
- **존중하되 무겁지 않게** — 추모는 곧 사랑을 표현하는 행위
- **따뜻한 경어** — 모든 안내는 `~합니다 / ~드립니다`
- 명령형 금지: "확인하세요" ❌ → "확인해 주세요" ✅
- 1인칭 거의 사용 안 함. 사용자에게는 `당신` 대신 **사람 중심 명사**(가족, 추모객, 방문객)

### 카피 라이팅 원칙
| 상황 | 좋은 예 | 피할 예 |
|---|---|---|
| CTA | `메시지 남기기` `추모하러 가기` | `클릭` `시작` `GO` |
| 안내문 | `가족의 따뜻한 마음을 담아 고인을 기억합니다` | `최고의 추모 솔루션` |
| 에러 | `잠시 후 다시 시도해 주세요` | `오류! 실패함` |
| 성공 | `메시지가 추모록에 등록되었습니다` | `완료! 🎉` |

### 한글 마이크로카피 규칙
- 자간 `-0.011em`, 줄간격 `1.65` 기본
- 마침표는 본문에만 사용 — 짧은 라벨/제목엔 생략
- 줄바꿈은 자연스러운 호흡 단위로
- 추모 메시지에서 자주 쓰는 키워드: `사랑합니다`, `그리움`, `영원히`, `고맙습니다`, `보고싶습니다`, `잊지 않겠습니다`

### 이모지 정책
- ❌ 일반 이모지(😊, 🎉)는 사용 금지 — 추모 맥락과 충돌
- ✅ 필요한 시각 신호는 **Phosphor 아이콘**으로 (촛불 🕯, 별, 깃털 등은 *아이콘*으로 표현)
- 예외: 시스템 외부 공유 텍스트에 한해 흰 국화·촛불 유니코드 절제 사용 가능

---

## 4. 비주얼 파운데이션

### 4.1 색상 (통합 팔레트)

**Primary — Navy 계열** (브랜드 깊이 / 헤더 / 핵심 텍스트)
- `#1F3556` Navy-900 · `#304D73` Navy-700 (기준) · `#4A6B96` Navy-500

**Accent — Warm Gold** (CTA / 강조 / 디바이더)
- `#A88845` Gold-700 · `#C7A65B` Gold-600 (CTA 기준) · `#C9A961` Gold-500

**Neutral — Warm Cream** (따뜻한 배경)
- `#FAF8F5` Cream-50 · `#F5F1E8` Cream-100 · `#F7F5F2` Paper

**Neutral — Cool Fog** (시원한 배경 / AI 콘텐츠 화면)
- `#E8EDF2` Fog · `#F1F4F8` Mist

**Spiritual Accents**
- `#A68EC7` Lavender-500 (영적·메시지 작성 칩) · `#8BA888` Sage-500 (가든 템플릿)

**Glass System**
- `rgba(255,255,255,0.78)` + `backdrop-filter: blur(20px) saturate(140%)`
- 항상 `inset 0 1px 0 rgba(255,255,255,0.5)` 하이라이트 동반

### 4.2 타이포그래피
- 패밀리: **Pretendard Variable** (자체 호스팅, `fonts/PretendardVariable.woff2`)
- 한글 자간 `-0.011em`, 줄간격 `1.65`
- Display 56/44 → H1 36 → H2 28 → H3 22 → H4 18 → Body 15 → Caption 12
- Weight: 400(Regular) / 500(Medium) / 600(SemiBold) / 700(Bold)
- 모든 토큰은 `colors_and_type.css`의 CSS 변수로 노출

### 4.3 배경 / 이미지 처리
- 히어로: **다크 네이비 그라데이션** + 부드러운 노이즈
- 감성 화면(메시지 작성): **촛불 보케 사진**(`assets/bg-bokeh-candles.jpg`)을 어두운 오버레이와 함께
- AI 생성/대시보드: **쿨 포그 배경**(`#E8EDF2`)에 화이트 카드
- 이미지 톤: 따뜻한 골든아워, 명도 컨트라스트 낮음, 그레인 가능

### 4.4 라운드 & 간격
- 라운드: `4 · 8 · 12 · 16 · 24 · 32 · 999` (xs → full)
- 간격 스케일: `4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 · 80 · 96`
- 카드 기본 라운드: `16px`, 큰 모달/시트: `24px`

### 4.5 그림자 (Soft Multi-layered)
- `xs`: `0 1px 2px rgba(31,53,86,0.04)`
- `sm`: `0 2px 8px rgba(31,53,86,0.06)`
- `md`: `0 6px 18px rgba(31,53,86,0.08) + 0 1px 2px rgba(31,53,86,0.04)`
- `lg`: `0 12px 32px rgba(31,53,86,0.10) + 0 2px 6px rgba(31,53,86,0.05)`
- `xl`: `0 24px 56px rgba(31,53,86,0.14)`
- `glass`: `0 8px 24px rgba(31,53,86,0.10) + inset 0 1px 0 rgba(255,255,255,0.5)`
- `gold`: `0 4px 16px rgba(199,166,91,0.28)` (Primary CTA 버튼)

### 4.6 보더 & 디바이더
- 기본 보더: `1px solid rgba(31,53,86,0.08)` — 거의 안 보일 정도로 옅게
- **골드 디바이더**: `linear-gradient(90deg, transparent, #C7A65B 50%, transparent)` 1px — 섹션 구분의 시그니처
- 글래스 보더: `1px solid rgba(255,255,255,0.6)`

### 4.7 애니메이션 & 인터랙션
- **이징**: `cubic-bezier(0.4, 0, 0.2, 1)` (스탠다드), 감성 화면은 `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out-expo)
- **Duration**: 보통 180ms / 강조 280ms / 페이지 트랜지션 420ms
- **Hover**: 버튼은 `translateY(-1px)` + 더 진한 색상; 카드는 그림자 `md → lg`로 부드럽게
- **Press**: `translateY(0)` 복귀 + 살짝 어둡게(8% 톤다운)
- **페이드**: 진입은 항상 `fade-in + up 8px`. **튕김(bounce) 금지** — 추모 맥락 부적합
- **로딩**: 스피너 대신 부드러운 **점멸 펄스** 또는 **shimmer**

### 4.8 투명도 & 블러
- 블러는 글래스 카드 / 모달 백드롭에만
- 풀스크린 백드롭: `rgba(31,53,86,0.55)` + `blur(8px)`
- 영상/이미지 위 텍스트: **다크 그라데이션 보호막** (`rgba(0,0,0,0.55) → 0`)

### 4.9 레이아웃 규칙
- Desktop: **1440px** 디자인 폭, 콘텐츠 max-width 1200px, 좌우 24~32 패딩
- Tablet: 1024px, 12 column
- Mobile: 390px, 4 column, 좌우 16 패딩
- 카드 그리드: 24px gap 기본

---

## 5. 아이코노그래피

### 시스템: **Phosphor Icons**
- 다양한 weight 지원(`thin`, `light`, `regular`, `bold`, `fill`, `duotone`)
- CDN: `https://unpkg.com/@phosphor-icons/web@2.1.1`
- 기본 weight: **regular** (1.5 stroke 상응)
- 헤더 액션은 **light**, 강조 상태는 **fill**
- 색상: 본문 텍스트와 동일(`--eruso-ink-700`), 활성 시 `--eruso-navy-700`

### 사용 예시
```html
<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css">
<i class="ph ph-flower"></i>
<i class="ph-bold ph-heart"></i>
<i class="ph-fill ph-candle"></i>
```

### 자주 쓰이는 아이콘
| 의미 | 아이콘 |
|---|---|
| 추모 | `ph-flower`, `ph-candle` |
| 메시지 | `ph-pencil-line`, `ph-chat-circle-text` |
| 사진/앨범 | `ph-images`, `ph-frame-corners` |
| 일정/예약 | `ph-calendar`, `ph-clock` |
| AI/마법 | `ph-sparkle`, `ph-magic-wand` |
| 가족/관계 | `ph-users-three`, `ph-heart` |
| 공유 | `ph-share-network`, `ph-paper-plane-tilt` |

### 절대 금지
- 직접 SVG를 그려서 비슷한 아이콘 흉내내기 ❌
- 이모지로 대체하기 ❌
- 두 weight 혼용(한 화면 내 `regular`와 `bold`를 의미 없이 섞기) ❌

### 로고
- `assets/logo-eruso.svg` — 풀 로고 (다크 텍스트, 라이트 배경용)
- `assets/logo-eruso-light.svg` — 풀 로고 (라이트 텍스트, 다크 배경용)
- `assets/logo-mark.svg` — 심볼만 (favicon / 좁은 공간)

---

## 6. 파일 인덱스

```
/
├─ README.md                    ← 이 문서
├─ SKILL.md                     ← 다른 프로젝트에서 이 시스템을 attach할 때 필요
├─ colors_and_type.css          ← 모든 토큰 + 기본 컴포넌트 클래스
├─ thumbnail.png                ← 시스템 커버 이미지
├─ fonts/
│   └─ PretendardVariable.woff2
├─ assets/
│   ├─ logo-eruso.svg
│   ├─ logo-eruso-light.svg
│   ├─ logo-mark.svg
│   ├─ bg-bokeh-candles.jpg     ← 메시지 작성용 보케 배경
│   ├─ bg-memorial-park.jpg     ← 히어로/풀블리드용
│   ├─ chrysanthemum.jpg        ← 흰 국화 (감성 컷)
│   ├─ template-classic.jpg
│   ├─ template-modern.jpg
│   ├─ template-garden.jpg
│   └─ template-minimal.jpg
├─ preview/                     ← 디자인 시스템 탭에 노출되는 카드들
│   └─ *.html  (color/type/spacing/components/brand)
└─ ui_kits/
    ├─ web/                     ← 사용자용 웹 플랫폼 (메인)
    │   ├─ README.md, index.html
    │   └─ *.jsx 컴포넌트
    ├─ mobile/                  ← 방문객/유가족 모바일 앱
    ├─ admin/                   ← 관리자 패널
    └─ public/                  ← 공개 추모관 페이지
```

---

## 7. 사용 가이드

### CSS 토큰 사용
```html
<link rel="stylesheet" href="colors_and_type.css">
<button class="eruso-btn eruso-btn-primary">메시지 남기기</button>
<div class="eruso-glass" style="padding: 24px;">…</div>
```

### React 컴포넌트
각 UI Kit의 `*.jsx` 파일을 참고. 모두 `window`에 export하여 다른 스크립트에서 재사용 가능합니다.

---

## ⚠️ 캐비엇 (Caveats)

- **Pretendard**를 한글 산세리프 표준으로 사용했습니다 — 와이어프레임에서 명시 폰트가 없어 가독성 기준으로 선택. 변경 원하시면 알려 주세요.
- 추모공원/촛불 등 사진은 **AI로 생성**된 것입니다. 실제 운영 시에는 라이선스가 명확한 사진 또는 클라이언트 제공 사진으로 대체하시기 바랍니다.
- 4개 템플릿(클래식/모던/가든/미니멀) 비주얼은 컨셉 인디케이션 수준입니다.
- 와이어프레임에 명시되지 않은 화면(랜딩, FAQ 등)은 IA 문서 기반으로 추론하여 디자인했습니다.
