# S3 웹 관리자 인벤토리 보고서
**작성일**: 2026-06-30  
**Phase**: R-2 PART A — D-0 인벤토리 (읽기 전용 탐색)  
**상태**: ✅ 완료

---

## [A-1] 코드 위치

| 구분 | 위치 | 비고 |
|------|------|------|
| **별도 repo** | ❌ 없음 | 단일 repo (eruso_eternal_memory) |
| **코드 경로** | `frontend/src/pages/` 내 혼재 | 별도 admin/ 폴더 없음 |
| **별도 도메인** | ❌ 없음 | `erum2026.co.kr/admin` (path 분리) |
| **admin 인증** | `/admin-login` → `AdminLoginPage.jsx` | 별도 로그인 페이지 |
| **보호 방식** | `ProtectedAdminRoute adminOnly` wrapper | `isAdmin()` role 체크 |

**구조 요약**: 라우팅으로만 분리 (`/admin/*` path). 별도 폴더/도메인/repo 없음.

---

## [A-2] 라우팅 및 진입점

| 경로 | 화면 | 접근 |
|------|------|------|
| `/admin-login` | `AdminLoginPage.jsx` | 공개 (관리자 로그인) |
| `/home` | `MemorialRoomPage` (adminOnly) | admin only |
| `/consultations` | `ConsultationAdminPage.jsx` (Layout 포함) | admin only |
| `/admin` | `CMSAdminPage.js` (Layout 포함) | admin only |
| `/home` | `UserHomePage` (allowAdmin 포함) | user + admin 공용 |
| `/memorial/:id` | `MemorialDetail` (allowAdmin) | user + admin 공용 |

**라우터 파일**: `frontend/src/App.js`  
**Layout 컴포넌트**: `Layout` (사이드바 포함) — admin 전용 화면에만 적용

---

## [A-3] 화면 인벤토리 및 S2 매핑

| S3 관리자 화면 | 경로 | 파일 | S2 대응 화면 | N/A 가능? |
|----------------|------|------|-------------|-----------|
| 관리자 로그인 | `/admin-login` | `AdminLoginPage.jsx` | `/login` (LoginPage.js) | ❌ 별도 필요 |
| 추모공원 홈 | `/home` | `MemorialRoomPage` (미파악) | `/home` (UserHomePage) | ❌ |
| 상담 요청 관리 | `/consultations` | `ConsultationAdminPage.jsx` | N/A (사용자에 없음) | ✅ N/A |
| CMS 대시보드 | `/admin` → dashboard 탭 | `CMSAdminPage.js` | N/A | ✅ N/A |
| CMS 앱가입자 | `/admin` → app_users 탭 | `CMSAdminPage.js` | N/A | ✅ N/A |
| CMS 커뮤니티 | `/admin` → community 탭 | `CMSAdminPage.js` | N/A | ✅ N/A |
| CMS 추모관관리 | `/admin` → memorial 탭 | `CMSAdminPage.js` | `/memorial/:id` | ❌ |
| CMS 회원/권한 | `/admin` → members 탭 | `CMSAdminPage.js` | N/A | ✅ N/A |
| CMS 통계/로그 | `/admin` → stats 탭 | `CMSAdminPage.js` | N/A | ✅ N/A |

**CMSAdminPage.js 탭 구조**:
- `dashboard`: 대시보드
- `app_users`: 앱 가입자 현황
- `community`: 커뮤니티 의견
- `memorial`: 추모관 관리
- `members`: 회원 및 권한
- `stats`: 통계 및 로그

---

## [A-4] 토큰/디자인 시스템 공유 여부

| 항목 | 현황 |
|------|------|
| **웹 토큰 파일** | `frontend/src/theme.css` (137개 변수) + `App.css` |
| **S2/S3 공유** | ✅ 동일 `theme.css` import 여부 확인 필요 |
| **admin 전용 theme** | ❌ 없음 |
| **admin 디자인 시안** | ❌ 없음 (시나리오 C 적용 — MobileHome 언어 자체 적응) |
| **CSS 변수 명명** | `--eruso-*` 293건 (공식) vs 단축 `--navy` 등 46건 (구버전) |

**theme.css 보유 핵심 토큰**:
- Navy: `--eruso-navy-900/800/700/600/500/300/100/50` ✅
- Gold: `--eruso-gold-700/600/500/400/200/100` ✅
- Cream: `--eruso-cream-50/100/200` ✅
- Glass: `--eruso-glass-white/strong/cream/nav/navy/border` ✅

**누락 CSS 변수** (R-2-0b 토큰 보강 PR 필요):
```css
--eruso-gradient-navy  /* 3-stop hero gradient */
--eruso-surface-glass  /* rgba(255,255,255,0.78) glass card */
--eruso-glass-sheet    /* 동일 — 모바일 C.glassSheet 대응 */
--eruso-fg2            /* divider/placeholder (= ink-400) */
```

---

## [A-5] 현재 v0.2 반영 현황

### S3 관리자 화면별 점수

| 화면 | LG | Bokeh | Glass | Gold | Cream | Typo | Score | HEX건 |
|------|----|-------|-------|------|-------|------|-------|-------|
| AdminLoginPage.jsx | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | 2/6 | 8건 |
| CMSAdminPage.js | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | 0/6 | **133건** |
| ConsultationAdminPage.jsx | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | 0/6 | 미검사 |
| AdminDashboardPage.jsx | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | 0/6 | 미검사 |

### S2 사용자 화면별 점수 (참고)

| 화면 | HEX건 | var(--) | 비고 |
|------|-------|---------|------|
| UserHomePage.js | 12건 | 0건 | v0.2 미이식 |
| LoginPage.js | 12건 | 0건 | v0.2 미이식 |
| MemorialDetail.js | 81건 | 114건 | 부분 v0.2 |
| MemorialPublicView.js | 7건 | 38건 | 부분 v0.2 |
| SignupPage.js | 0건 | 6건 | 상대적 양호 |

---

## R-2 3-Surface 매트릭스 (초기 현황)

| 화면 | S1 모바일 | S2 웹사용자 | S3 관리자 |
|------|-----------|-------------|-----------|
| Login | 6/6 ✅ (b15) | 0/6 ❌ | 2/6 ❌ |
| Home | 3/6 ❌ | 0/6 ❌ | 0/6 ❌ |
| MemorialDetail | 5/6 ❌ | ~3/6 ❌ | N/A (승인 필요) |
| Guestbook | 5/6 ❌ | ~2/6 ❌ | N/A (승인 필요) |
| Album | 0/6 ❌ | ❌ | N/A (승인 필요) |
| CreateMemorial | 0/6 ❌ | ❌ | 0/6 ❌ |
| PublicMemorial | 0/6 ❌ | ~2/6 ❌ | N/A ✅ (공개 열람) |
| Profile | 0/6 ❌ | ❌ | N/A (승인 필요) |
| Community | 0/6 ❌ | ❌ | 0/6 ❌ |
| Plan | 0/6 ❌ | ❌ | N/A ✅ |
| Register | 0/6 ❌ | 0/6 ❌ | N/A ✅ |
| Settings | 0/6 ❌ | ❌ | N/A ✅ |

---

## 결론 및 권고

### 즉각 조치 필요
1. **theme.css 4개 토큰 추가** (R-2-0b) — `--eruso-gradient-navy` 등
2. **AdminLoginPage.jsx v0.2 재작성** — R-2-1 S3 범위
3. **CMSAdminPage.js v0.2 이식** — HEX 133건 → CSS var 교체 (R-2 병행)

### N/A 사전 승인 요청 목록
디자인 오너 승인 필요:
- `MemorialDetail` S3: 관리자도 같은 화면 접근 → adminOnly 아님 → N/A 부적절
- `Guestbook` S3: 모더레이션 기능 없음 → N/A 가능
- `Album` S3: 검수 기능 없음 → N/A 가능
- `Profile` S3: admin이 타인 프로필 열람 불가 → N/A 가능
- `PublicMemorial` S3: 공개 열람 (누구나) → N/A 가능 ✅
- `Plan` S3: 관리자 플랜 화면 없음 → N/A 가능 ✅
- `Register/Settings` S3: admin 전용 없음 → N/A 가능 ✅

### S3 전용 화면 (R-2 신규 추가)
- `ConsultationAdminPage` — S2 대응 없음 → S3 단독 (v0.2 이식 필요)
- `CMSAdminPage` — S2 대응 없음 → S3 단독 (v0.2 이식 필요)
