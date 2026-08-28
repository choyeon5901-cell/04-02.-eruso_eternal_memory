# 관리자(S3) UI/UX 설계서

**버전**: v0.2 (Phase 2 코드 적용)  
**작성일**: 2026-08-02 · **갱신**: 2026-08-02  
**범위**: 웹 관리자(S3) only — S1 앱 / S2 사용자 화면 제외  
**관련 SoT**: [design-tokens.md](./design-tokens.md), `frontend/src/theme.css`  
**구현**: `frontend/src/admin.css`, `frontend/src/components/admin/`

---

## 0. 목적과 원칙

### 0.1 왜 필요한가

현재 관리자 화면은 페이지마다 인라인 `S.*` 스타일 + `mobile.css` 오버라이드로 정렬·카드·버튼을 맞춰 왔다.  
그 결과 동일 패턴(검색/초기화, 테이블, 상태 배지, 저장 바)이 화면마다 다르게 보이고, 모바일에서 깨짐·부유 버튼·흰 라운드 박스 조잡함이 반복된다.

본 문서는 **관리자 레이아웃·공통 컴포넌트·화면별 UX의 Single Source of Truth**이다.  
Phase 2에서 `Admin*` 공통 컴포넌트와 7화면 적용을 진행했다. UI 변경 시 **문서 → 컴포넌트 → 화면** 순으로 맞춘다.

### 0.2 설계 방향 (확정)

| 구분 | 소비자(S1/S2) | 관리자(S3) |
|------|---------------|------------|
| 표면 | 글래스·라운드 카드·감성 | **운영형 Flat Layout** |
| 카드 | `radius-card` 16px + glass | **흰 라운드 카드 기본 금지** |
| 구분 | 그림자·blur | **1px hairline + 섹션 타이틀** |
| 컴포넌트 | `Eruso*` (유지) | **`Admin*` 전용** (Eruso 글래스 강제 적용 금지) |

### 0.3 핵심 규칙 (한눈에)

1. **토큰만 사용** — HEX 직접 기입 금지 → `var(--eruso-*)`
2. **Flat** — 흰 라운드 박스·다중 그림자·글래스 blur 관리자 본문에 사용하지 않음
3. **정렬** — 짧은 라벨/배지/숫자 = 중앙 / 이름·제목·본문 = 왼쪽 / 필터 액션 = 중앙
4. **타이포** — `word-break: keep-all`, 줄간 1.35~1.5, 테이블 `nowrap` + 가로 스크롤
5. **저장 액션** — 문서 흐름 하단 바 (sticky 부유·떠 있는 흰 카드 금지)
6. **결과 영역** — 필터만 보이고 결과가 사라지면 안 됨 (항상 min-height 확보)

---

## 1. Foundations

### 1.1 색 (토큰 참조)

| 역할 | 토큰 | 용도 |
|------|------|------|
| 셸 배경 | `--eruso-cream-50` / `--eruso-paper` | 페이지 배경 |
| 사이드/탑바 | `--eruso-navy-900` | 관리자 셸 |
| 액센트 | `--eruso-gold-600` | CTA·강조·활성 내비 |
| 본문 텍스트 | `--eruso-ink-900` ~ `--eruso-ink-500` | 제목~보조 |
| 구분선 | `rgba(31,53,86,0.08~0.10)` 또는 `--eruso-nav-border` | hairline |
| 성공/경고/위험 | `--eruso-success` / `--eruso-warning` / `--eruso-danger` | 배지·배너 |
| 헤더 그라데이션 | `--eruso-gradient-navy` | `AdminPageHeader` |

관리자 전용 추가 토큰이 필요하면 `theme.css` + `design-tokens.md`에 **같은 PR**로 등록한다.

### 1.2 타이포

| 역할 | 크기 | 굵기 | 줄간 | 비고 |
|------|------|------|------|------|
| Page title (헤더 내) | 18~20px | 700 | 1.35 | `keep-all` |
| Section title | 15~16px | 800 | 1.35 | |
| Body | 13~14px | 400~500 | 1.45~1.5 | |
| Caption / label | 11~12px | 600~700 | 1.3 | 필드 라벨 |
| Table cell | 13px | 400~700 | 1.4 | `nowrap` 기본 |
| Badge | 11px | 700 | 1.3 | 중앙, `nowrap` |

폰트: Pretendard / Noto Sans KR (기존 `theme.css` 로드).

**금지**: `overflow-wrap: anywhere`를 관리자 셸·테이블에 걸어 한글이 한 글자씩 세로로 깨지는 패턴.

### 1.3 간격 스케일

| 토큰(개념) | px | 용도 |
|------------|-----|------|
| space-1 | 4 | 칩 내부 미세 |
| space-2 | 8 | 버튼 gap, 칩 gap |
| space-3 | 12 | 필터 필드 gap, 섹션 패딩 |
| space-4 | 16 | 페이지 좌우 패딩(모바일) |
| space-5 | 24 | 섹션 간(데스크톱), 페이지 패딩 |

### 1.4 Radius (관리자 예외)

| 요소 | Radius | 비고 |
|------|--------|------|
| 섹션/패널/카드 대체 | **0** | 라운드 박스 없음 |
| 입력·셀렉트 | 6~8px | 컨트롤만 |
| 버튼 | 6~8px | |
| 배지 | 6px | pill(99) 남용 금지 — 상태 필터 칩은 사각에 가깝게 |
| 아바타 | 50% | 예외 허용 |

### 1.5 Z-index

| 레이어 | z-index | 용도 |
|--------|---------|------|
| content | 1 | 기본 |
| sticky-table-head | 2 | 테이블 thead |
| page-header | 10 | (필요 시) |
| mobile-topbar | 100 | |
| drawer-backdrop | 19999 | |
| drawer | **20000** | `MobileSitemapDrawer` portal |

### 1.6 정렬 규칙

| 콘텐츠 유형 | 정렬 | 예시 |
|-------------|------|------|
| 짧은 상태/배지 (1~4자) | **중앙** | 보류, 승인, 공개 |
| 숫자·순번·아이콘 열 | **중앙** | #, 건수, 상세 버튼 |
| 이름·제목·본문·긴 텍스트 | **왼쪽** | 추모관명, 고인, 의견 제목 |
| 필터 액션(검색/초기화) | **중앙** | 모든 관리 검색 폼 |
| 페이지 헤더 보조 액션(목록 등) | **중앙**(모바일) / 우측(데스크톱 ≥768) | 부고장 ← 목록 |
| 폼 하단 저장 버튼 | **중앙** | 초안 저장 / 공개 저장 |

### 1.7 브레이크포인트

| 이름 | 조건 | 셸 |
|------|------|-----|
| mobile | `max-width: 767px` | 탑바 56 + 햄버거 드로어 |
| desktop | `min-width: 768px` | 사이드바 220 + main |

### 1.8 금지 패턴 (Do Not)

| 금지 | 이유 | 대안 |
|------|------|------|
| 흰 배경 + 큰 border-radius + box-shadow 카드 남발 | 조잡·정렬 붕괴 | `AdminSection` hairline |
| `position: sticky` + 반투명 떠있는 저장 바 | “붕 뜸” | `AdminFormActions` 문서 하단 |
| 페이지별 media query 복붙 | 땜질 유지 | `admin.css` + 공통 컴포넌트 |
| 필터만 있고 결과 영역 height 0 | 조회 결과 안 보임 | results `min-height: 280~320` |
| 홀수 개 상태 칩으로 빈 칸 | 그리드 불안정 | brand filler 타일 |
| 기간 검색이 여러 줄로 깨짐 | 가독성 | `AdminPeriodFilter` 한 줄 |

---

## 2. Shell (관리자 골격)

### 2.1 Desktop (≥768)

```
┌──────────┬─────────────────────────────┐
│ Sidebar  │ Main (flex column)          │
│ 220px    │  ┌ AdminPageHeader ──────┐  │
│ navy     │  ├ AdminPageBody (scroll)┤  │
│          │  │  sections / tables    │  │
│          │  └───────────────────────┘  │
└──────────┴─────────────────────────────┘
```

- Sidebar 폭: **220px** 고정
- Main: `flex:1; min-width:0; min-height:0; overflow:hidden; flex-direction:column`
- Body만 스크롤 (`AdminPageBody`), 셸은 `100vh` 고정

### 2.2 Mobile (≤767)

```
┌─────────────────────────────┐
│ Topbar 56 (브랜드 + 햄버거)  │
├─────────────────────────────┤
│ Main (scroll)               │
└─────────────────────────────┘
     └ Drawer → createPortal(document.body), z=20000
```

- 드로어는 **관리자 본문 CSS와 격리** (portal + `.mobile-sitemap-drawer` 자체 스타일)
- 본문 `overflow`가 드로어를 깨뜨리지 않도록 body lock은 드로어 마운트 시에만

### 2.3 NAV 항목 (고정)

| 순서 | 라벨 | path |
|------|------|------|
| 1 | 대시보드 | `/admin/dashboard` |
| 2 | 추모관 관리 | `/admin/home` |
| 3 | 부고장 등록 | `/admin/funeral-notices` |
| 4 | 상담·이용신청 | `/consultations` |
| 5 | 커뮤니티 의견 | `/admin/community` |
| 6 | 통계 및 로그 | `/admin/stats` |
| 7 | 시스템 관리 | `/admin` |

구현 파일: `frontend/src/components/Layout.jsx`, `MobileSitemapDrawer.jsx`

### 2.4 Page Chrome

모든 관리 페이지는 아래 중 하나를 따른다.

**A. Navy Header형** (추모관, 부고장 등)

```
AdminPage
  AdminPageHeader  — gradient, overline, title, sub, action slot
  AdminPageBody    — padding, scroll, children
```

**B. Inline Title형** (상담, CMS 탭)

```
AdminPage (no navy block)
  AdminPageBody
    h1 + description
    ...
```

모바일에서 A형의 `action`(예: ← 목록)은 **헤더 하단 중앙**에 배치한다.

---

## 3. Common Components

코드 위치(Phase 2): `frontend/src/components/admin/` + `frontend/src/admin.css`  
클래스 prefix: `admin-*`

### 3.1 `AdminPage` / `AdminPageHeader` / `AdminPageBody`

**역할**: 페이지 골격 통일

| Prop | 타입 | 설명 |
|------|------|------|
| `title` | string | 필수 |
| `overline` | string | 예: `memorial admin` |
| `sub` | string | 타이틀 옆 보조 |
| `desc` | string | 헤더 설명 |
| `action` | ReactNode | 헤더 액션 슬롯 |
| `variant` | `'navy' \| 'plain'` | 기본 navy |

- Desktop: 헤더 패딩 20~28, 액션 우측  
- Mobile: 헤더 패딩 16~18, 액션 중앙 풀폭  
- **Do**: 모든 관리 페이지를 이 골격으로 감싼다  
- **Don't**: 페이지마다 `pageWrap`/`Header` 함수를 새로 정의

### 3.2 `AdminSection`

**역할**: 흰 라운드 카드 대체 — 섹션 구분

| Prop | 설명 |
|------|------|
| `title` | 섹션 제목 |
| `desc` | 한 줄 설명 |
| `children` | 본문 |

시각: `padding: 16px 0`, 하단 hairline, `background: transparent`, `border-radius: 0`, `box-shadow: none`

- **Do**: 폼 블록·통계 블록을 Section으로 나눈다  
- **Don't**: `background:#fff; borderRadius:14; boxShadow:...` 카드

### 3.3 `AdminFilterBar`

**역할**: 검색 조건 그리드 + 액션

| Prop | 설명 |
|------|------|
| `onSubmit` | form submit |
| `children` | 필드들 (label+control) |
| `actions` | 검색/초기화 버튼 노드 |

레이아웃:
- Desktop: CSS grid `repeat(auto-fit, minmax(140px, 1fr))` + actions 마지막 열 또는 다음 행
- Mobile: 1열, **actions는 항상 `grid-column: 1 / -1`, `justify-content: center`**

클래스: `admin-filter-form`, `admin-filter-actions`

- **Do**: 검색·초기화 minWidth 88~96, height 40, 중앙  
- **Don't**: 액션을 왼쪽 끝에만 붙이기

### 3.4 `AdminPeriodFilter`

**역할**: 통계 등 기간 검색 한 줄

구성:
1. (선택) 프리셋 칩 행: 오늘 / 7일 / 30일 / 이번달 / 전체 — 가로 스크롤 허용
2. **필수 한 줄**: `[dateFrom] ~ [dateTo] [조회]` — `flex-wrap: nowrap`, date는 `flex:1; min-width:0`

클래스: `admin-period-search`, `admin-period-row`

- **Do**: 조회 버튼을 같은 행에 유지  
- **Don't**: 시작일·종료일을 각각 풀폭 행으로 세로 스택(모바일에서도 nowrap 유지, 필요 시 가로 스크롤)

### 3.5 `AdminStatGrid` / `AdminStatTile`

**역할**: KPI 타일

| Prop (Tile) | 설명 |
|-------------|------|
| `label` | 지표명 |
| `value` | 숫자/문자 |
| `accent` | 상단 border 색 토큰 |

- Mobile: **2열**  
- Desktop: 3~4열 (`repeat(N, minmax(0,1fr))`)  
- 타일: radius 6, 약한 배경, **그림자 없음**, 텍스트 중앙  
- **Don't**: glass blur + radius 12+ 카드

### 3.6 `AdminStatusChipGrid`

**역할**: 상태 필터 칩 그리드 (커뮤니티 등)

규칙:
- Mobile 2열
- **타일 개수는 짝수** — 홀수면 마지막에 brand filler (`ERUSO` / `영원한 기억`) 삽입
- 칩 라벨·숫자 **중앙 정렬**, `keep-all`
- filler는 클릭 불가, 네이비 그라데이션

### 3.7 `AdminDataTable`

**역할**: 데이터 테이블 + 가로 스크롤

구조:
```
.admin-table-scroll (overflow-x: auto)
  table.admin-data-table (width: max-content; min-width: 100%)
```

| 규칙 | 내용 |
|------|------|
| th/td | `white-space: nowrap`, `vertical-align: middle` |
| 긴 텍스트 열 | `admin-cell-wrap` + max-width + 왼쪽 정렬 |
| 상태 열 | `AdminBadge` 중앙 |
| 빈/로딩 | `AdminEmptyState`를 tbody colspan으로 |

- **Do**: `table-layout: fixed`로 강제하지 말 것 (모바일 깨짐)  
- **Don't**: 셀에 `overflow-wrap: anywhere`

### 3.8 `AdminBadge`

**역할**: 짧은 상태 표시

| Prop | 설명 |
|------|------|
| `tone` | `neutral \| info \| success \| warning \| danger \| brand` |
| `children` | 라벨 |

시각: `inline-flex`, center, padding `3px 10px`, radius 6, font 11/700, `white-space: nowrap`

- **Do**: “보류” 같은 짧은 글도 중앙  
- **Don't**: 긴 문장을 배지에 넣기

### 3.9 `AdminButton`

**역할**: 관리자 버튼 (ErusoButton과 분리 — radius/감성 다름)

| variant | 용도 |
|---------|------|
| `primary` | 검색, 저장, 주요 액션 — navy |
| `secondary` | 취소, 목록, 초안 — outline |
| `gold` | 공개 저장 등 강조 CTA |
| `ghost` | 아이콘/보조 |

| size | height | minWidth |
|------|--------|----------|
| `md` | 40 | 88 |
| `lg` | 44 | 120 |

- **Do**: 필터 액션·저장 바에만 이 컴포넌트 사용  
- **Don't**: 페이지마다 padding/borderRadius 인라인 재정의

### 3.10 `AdminEmptyState` / `AdminErrorBanner`

| 컴포넌트 | 용도 |
|----------|------|
| EmptyState | 결과 0건, 중앙, 보조 CTA 가능 |
| ErrorBanner | API/권한 오류, danger 톤, radius 6, 풀폭 |

상담 등에서 401/403 시: “새로고침 후 재로그인” 문구 표준화.

### 3.11 `AdminFormActions`

**역할**: 등록/수정 하단 저장 바

- `position: static` (문서 흐름)
- 상단 hairline, 버튼 중앙, gap 10
- 페이지 하단 padding으로 스크롤 여유 확보
- **Don't**: sticky + 반투명 떠있는 박스

### 3.12 `AdminSplitPane`

**역할**: 추모관 목록 + 상세/오버뷰

- Desktop: 2열 grid (목록 | 패널)  
- Mobile: 1열 — 목록 위, 패널 아래 (`admin-room-split`)  
- 패널도 Flat (흰 라운드 카드 금지), 선택 행만 navy tint

---

## 4. 화면별 UI/UX 설계서

공통 수락 기준(전 화면):

- [ ] 흰 라운드 카드 남용 없음 (Flat Section)
- [ ] 검색/초기화 중앙
- [ ] 짧은 배지 중앙, 긴 텍스트 왼쪽
- [ ] 모바일에서 한글 세로 깨짐 없음
- [ ] 햄버거 드로어가 본문을 깨뜨리지 않음

---

### 4.1 대시보드 — `/admin/dashboard`

| 항목 | 내용 |
|------|------|
| **목적** | 가입·요금제·최근 추이 한눈에 |
| **파일** | `CMSAdminPage.js` → `DashboardTab` |
| **정보 구조** | PageHeader(plain) → StatGrid → Section(요금제) → Section(일별/신규) |
| **컴포넌트** | `AdminPage(plain)`, `AdminStatGrid`, `AdminSection`, (표 필요 시) `AdminDataTable` |
| **모바일** | Stat 2열, 섹션 세로 스택 |
| **수락** | KPI가 카드 더미처럼 보이지 않고 그리드로 정렬 |

---

### 4.2 추모관 관리 — `/admin/home`

| 항목 | 내용 |
|------|------|
| **목적** | 추모관 검색·선택·메타 편집·권한 |
| **파일** | `MemorialRoomPage.js` |
| **정보 구조** | Navy Header(+새 추모관) → FilterBar → 공개필터 칩 → SplitPane(목록\|상세/오버뷰) |
| **컴포넌트** | `AdminPage(navy)`, `AdminFilterBar`, `AdminSplitPane`, `AdminDataTable`, `AdminButton` |
| **모바일** | Split 세로, 목록 max-height ~48vh, 검색/초기화 중앙 |
| **수락** | 초기화가 왼쪽으로 치우치지 않음 / 목록·패널 직각 정렬 |

**플로우**

```
검색 → 목록 행 선택 → 우측(하단) 패널 편집 → 저장
미선택 시 Overview(통계/안내) 표시
```

---

### 4.3 부고장 등록 — `/admin/funeral-notices`

| 항목 | 내용 |
|------|------|
| **목적** | 부고 목록 조회 / 신규·수정 |
| **파일** | `FuneralNoticeAdminPage.jsx` |
| **모드** | `list` \| `edit` (new 포함) |

**목록 모드**

- Header + Filter(키워드·공개여부) + DataTable
- Flat list container (흰 라운드 박스 제거)

**등록/수정 모드**

- Header + **← 목록** (모바일 중앙)
- Sections: 등록방식 / 고인 / 빈소·발인 / 상주·계좌 / (공개링크)
- 하단 `AdminFormActions`: 초안 저장 · 공개 저장 (중앙, 붕 뜨지 않음)

| **수락** | 저장 버튼이 콘텐츠에 붙어 보임 / 목록 버튼 중앙(모바일) |

---

### 4.4 상담·이용신청 — `/consultations`

| 항목 | 내용 |
|------|------|
| **목적** | 이용신청 검색·상태 변경·추모관 생성 |
| **파일** | `ConsultationAdminPage.jsx` |
| **정보 구조** | plain title → FilterBar → **Results(항상 표시)** → Pagination → Detail/Modal |
| **컴포넌트** | `AdminFilterBar`, `AdminDataTable`, `AdminBadge`, `AdminEmptyState`, `AdminErrorBanner` |
| **모바일** | 필터 1열, 액션 중앙, 결과 `min-height ≥ 280`, 테이블 가로 스크롤 |
| **인증** | `getAccessToken({ context: 'admin' })` |
| **수락** | 검색 UI만 보이고 표가 안 뜨는 현상 없음 / 로딩·0건·에러 상태 구분 |

**상태 배지 (예시)**  
①이용신청 · ②승인검토 · ③사용승인 · ④추모방완료 · 취소 — 모두 `AdminBadge` 중앙

---

### 4.5 커뮤니티 의견 — `/admin/community`

| 항목 | 내용 |
|------|------|
| **목적** | 의견 상태별 필터·검토·반영 |
| **파일** | `CMSAdminPage.js` → `CommunityTab` |
| **정보 구조** | StatusChipGrid(짝수) → FilterBar → DataTable → Detail Modal |
| **컴포넌트** | `AdminStatusChipGrid`(+filler), `AdminFilterBar`, `AdminDataTable`, `AdminBadge` |
| **모바일** | 칩 2열, 홀수 시 filler, 필터 액션 중앙 |
| **수락** | 홀수 칩으로 빈 칸이 생기지 않음 / “보류” 등 중앙 |

---

### 4.6 통계 및 로그 — `/admin/stats`

| 항목 | 내용 |
|------|------|
| **목적** | 기간별 가입·추모관·커뮤니티 지표 |
| **파일** | `CMSAdminPage.js` → `StatsTab` |
| **정보 구조** | PeriodFilter → StatGrid → (일별/세부 Section) |
| **컴포넌트** | `AdminPeriodFilter`, `AdminStatGrid`, `AdminSection` |
| **모바일** | **기간 date~date+조회 한 줄**, 프리셋은 별도 가로 스크롤 행 |
| **수락** | 기간 입력이 세로로 세 줄 되지 않음 |

---

### 4.7 시스템 관리 — `/admin`

| 항목 | 내용 |
|------|------|
| **목적** | 회원·PII·빌링·권한 등 운영 도구 |
| **파일** | `CMSAdminPage.js` → system + `SystemSecondaryGate` |
| **정보 구조** | Secondary tabs → 각 도구는 `AdminSection` 스택 |
| **컴포넌트** | `AdminSection`, `AdminFilterBar`(검색), `AdminDataTable`, `AdminButton` |
| **모바일** | 탭 가로 스크롤, 섹션 Flat, 요약 카드 2열 |
| **수락** | 글래스 카드 더미가 아니라 섹션 단위로 읽힘 |

서브: 앱 가입자 / PII 복호화 / 빌링 / 회원·권한 등 — 각각 Section 경계를 명확히.

---

## 5. 정보 구조 요약 (전체)

```mermaid
flowchart LR
  Layout[Admin Layout Shell]
  Layout --> Dash[Dashboard]
  Layout --> Rooms[Memorial Rooms]
  Layout --> Funeral[Funeral Notices]
  Layout --> Consult[Consultations]
  Layout --> Community[Community]
  Layout --> Stats[Stats]
  Layout --> System[System]

  Rooms --> FilterBar
  Rooms --> SplitPane
  Consult --> FilterBar
  Consult --> DataTable
  Community --> ChipGrid
  Community --> FilterBar
  Stats --> PeriodFilter
  Funeral --> FormActions
```

---

## 6. Phase 2 마이그레이션 체크리스트

### 6.1 인프라

- [ ] `frontend/src/components/admin/index.js` 배럴 export
- [ ] `frontend/src/admin.css` 프리미티브 (filter, table, period, split, form-actions)
- [ ] `index.js` / `App.js`에서 `admin.css` import
- [ ] `Layout.jsx` HEX → 토큰, 클래스 `admin-layout-shell` 유지
- [ ] `mobile.css`의 admin 땜질 규칙을 `admin.css`로 이관 후 축소

### 6.2 컴포넌트 구현 순서

1. `AdminButton`, `AdminBadge`, `AdminSection`
2. `AdminPage` / Header / Body
3. `AdminFilterBar`, `AdminPeriodFilter`
4. `AdminDataTable`, `AdminEmptyState`, `AdminErrorBanner`
5. `AdminStatGrid`, `AdminStatusChipGrid`
6. `AdminFormActions`, `AdminSplitPane`

### 6.3 화면 적용 순서

| 순 | 화면 | 교체 포인트 |
|----|------|-------------|
| 1 | 상담 | FilterBar + Results min-height + Table + Badge |
| 2 | 추모관 | FilterBar 중앙 + SplitPane Flat + Table |
| 3 | 부고장 | FormActions + Header 목록 중앙 + Flat list |
| 4 | 커뮤니티 | ChipGrid filler + FilterBar |
| 5 | 통계 | PeriodFilter 한 줄 |
| 6 | 대시보드 | StatGrid Flat |
| 7 | 시스템 | Section 스택 |

### 6.4 페이지별 제거 대상

| 파일 | 제거할 패턴 |
|------|-------------|
| `CMSAdminPage.js` | 페이지 로컬 `S.card` 글래스/라운드, 중복 media query |
| `MemorialRoomPage.js` | 흰 `borderRadius:14` 카드, 인라인 filter actions |
| `FuneralNoticeAdminPage.jsx` | 로컬 `card`/`toolbar` 라운드, sticky 저장 바 |
| `ConsultationAdminPage.jsx` | 흰 filter 카드, 페이지 전용 button 스타일 |
| `mobile.css` | 화면별 `!important` 땜질 (프리미티브로 대체된 것) |

### 6.5 완료 정의 (Definition of Done)

- 관리자 7화면이 `Admin*` 조합만으로 레이아웃됨
- 신규 관리 화면 추가 시 본 문서 컴포넌트만 사용
- HEX 하드코딩 관리자 경로에서 실질적 0에 근접
- 모바일 767 기준 QA: 햄버거 / 필터 중앙 / 테이블 스크롤 / 저장 바 / 기간 한 줄

---

## 7. 파일 매핑 (현행 → 목표)

| 현행 | 목표 |
|------|------|
| `Layout.jsx` 인라인 S | `admin-layout` + 토큰 |
| 각 페이지 `S.card` | `AdminSection` |
| `form.admin-*-search` 복붙 | `AdminFilterBar` |
| `admin-period-row` 인라인 | `AdminPeriodFilter` |
| sticky funeral bar | `AdminFormActions` |
| status span 인라인 | `AdminBadge` |
| `mobile.css` admin 블록 | `admin.css` |

---

## 8. 동안님 수정용 메모란 (합의 전)

아래를 수정·체크해 주시면 Phase 2에 반영합니다.

### 8.1 방향

- [ ] Flat Layout(흰 라운드 카드 금지) 유지한다
- [ ] 변경: _________________________________
- [ ] 소비자 Eruso 글래스를 관리자에도 일부 쓰고 싶다 (어디: ________)

### 8.2 정렬

- [ ] 검색/초기화 **중앙** 유지
- [ ] 헤더 액션(목록): 모바일 중앙 / 데스크톱 우측 — OK
- [ ] 변경: _________________________________

### 8.3 컴포넌트

- [ ] 목록의 Admin* 세트 충분하다
- [ ] 추가 필요: _________________________________
- [ ] 제외/통합: _________________________________

### 8.4 화면 우선순위 (Phase 2 적용 순서 변경)

현재: 상담 → 추모관 → 부고장 → 커뮤니티 → 통계 → 대시보드 → 시스템  
원하는 순서: _________________________________

### 8.5 PM 확정 요청 (반영됨 · v0.2)

- 반응형 · 폰/태블릿 단일 UI → §1.7 + admin.css
- 가로·세로·중앙·상·하 정렬 → §1.6
- 불필요 줄바꿈 방지 → keep-all / nowrap / PeriodFilter 한 줄
- Flat · 라운드 박스 제거 → §0.2 / AdminSection

---

## 9. 변경 이력

| 버전 | 날짜 | 내용 |
|------|------|------|
| v0.1 | 2026-08-02 | 초안 — Foundations / Shell / Common / 7화면 / 마이그레이션 |
| v0.2 | 2026-08-02 | Phase 2 — admin.css + Admin* 구현, Layout 토큰화, 7화면 적용, §8.5 반영 |

---

**다음 단계**: 모바일·태블릿에서 7화면 QA → 이슈는 `Admin*` / `admin.css`에만 수정 (페이지 인라인 땜질 금지).
