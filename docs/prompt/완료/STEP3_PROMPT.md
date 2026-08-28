# STEP 3 — 미해결 항목 후속 처리

> STEP 2(MemorialDetailScreen 시안 정렬)는 시안 일치 체크리스트 17개 + 실기기 시나리오 9개 모두 통과로 완료됨.
> 본 프롬프트는 STEP 2 보고서의 "미해결 / 확인 사항" 5개 항목을 정리하여 후속 작업으로 분리한 지시서입니다.

---

## 0. 진행 원칙

- **STEP 2와 동일한 제약 유지**: 비즈니스 로직 변경 금지, HEX 직접 사용 금지(rgba 그림자 제외), 범위 확장 금지.
- **각 항목은 독립 PR 단위로 처리 가능**. 우선순위(P0→P2) 따라 순차 진행.
- **하나씩 끝낼 때마다 보고**. 한 번에 다 묶지 말 것.

---

## P0 — 네비게이션 갭 (사용자에게 즉시 보이는 기능 부재)

### 3-1. `GuestbookCompose` 라우트 결정

**현재 상태**: `MemorialDetailScreen`의 FloatingCTA "메시지 남기기"가 `"Guestbook"` 라우트로 navigate. GuestbookScreen이 작성 UI를 포함하고 있어 동작은 하나, 진입 시 작성 모드인지 조회 모드인지 불명확.

**결정 필요**:
- **옵션 A**: 신규 `GuestbookComposeScreen` 추가 — 작성 전용 풀스크린 모달. GuestbookScreen은 조회 전용.
- **옵션 B**: 기존 GuestbookScreen에 `mode: 'compose' | 'list'` param 추가 — 진입 시 작성 영역으로 자동 스크롤 + 키보드 포커스.
- **옵션 C**: 현 상태 유지 — `// TODO` 주석만 제거하고 `"Guestbook"` 라우트로 확정.

**권장**: **옵션 B**. 신규 화면 1개 추가 비용 없고, 시안의 "메시지 남기기" 흐름(작성 → 등록 → 추모록 목록으로 복귀)에 자연스럽게 매핑됨. 사용자가 작성 후 자기 메시지가 리스트에 추가되는 것을 즉시 확인 가능.

**구현 시 변경 파일**:
- `src/screens/GuestbookScreen.js` — route param 처리, useEffect로 mode==='compose'면 작성 영역 포커스
- `src/screens/MemorialDetailScreen.js` — `navigation.navigate('Guestbook', { memorialId: memorial.id, mode: 'compose' })`로 변경
- `// TODO(handoff)` 주석 제거

**보존**: GuestbookScreen의 기존 기능(목록 조회, 작성 API 호출) 무변경.

---

## P0 — 백엔드 데이터 부재 (UX 망가짐)

### 3-2. 통계 API 미지원 — 즉시 임시 UX 결정

**현재 상태**: `todayVisits / totalVisits / messageCount` 필드가 API에 없어서 실기기에서 **3개 모두 `0` 표시**. 시안의 활기찬 인상(24 / 1,842 / 248)과 정반대로 추모관이 방치된 느낌을 줌.

**결정 필요 (UX 응급처치)**:
- **옵션 A**: 통계 행 전체 숨김 — API 지원 전까지 깔끔하지만 화면 정보량 감소
- **옵션 B**: `messageCount`만 표시 (3컬럼 → 1컬럼) — 추모록 메시지 수는 클라이언트에서 `messages.length`로 즉시 계산 가능
- **옵션 C**: 0 표시 그대로 + skeleton/shimmer로 "데이터 준비중" 시각 신호 — 임시 처방이지만 0 표시는 부정 인상 유발

**권장**: **옵션 B**. 클라이언트에서 즉시 계산 가능한 `messageCount`만 살리고 방문 통계는 백엔드 작업 완료 시 점진 추가. 3컬럼 → 1컬럼 전환 시 시안의 통계 행 카드 박스는 유지하되 가운데 정렬.

**구현 시 변경 파일**:
- `src/screens/MemorialDetailScreen.js` — `StatsRow` 컴포넌트 단순화
  - `messageCount`는 BookTab에서 받은 messages 길이로 계산 (state hoisting 또는 useMemo)
  - 시안 스타일(`bg: C.white`, `borderRadius: 14`, `padding: 14h 18v`) 유지
  - 라벨: "추모록" / 숫자: `messages.length` / 단위: "메시지"

**병행 작업 (백엔드 팀)**:
- API에 다음 필드 추가 요청:
  - `memorial.todayVisits` (오늘 방문, integer)
  - `memorial.totalVisits` (누적 방문, integer)
  - `memorial.messageCount` (메시지 수, integer — 클라 계산 대신 서버 단일 값 권장)
- 추가되면 옵션 B → 3컬럼 복귀, 코드 변경은 데이터 소스만 교체

---

## P1 — 디자인 시스템 보강 (다음 화면 작업 효율 향상)

### 3-3. Typography 토큰 5개 신규 추가

**현재 상태**: STEP 2에서 시안 fontSize/fontWeight를 인라인 명시로 처리. 다음 화면 작업할 때마다 동일한 인라인 spec 반복 → 토큰화 필요.

**추가 대상 토큰** (`src/theme/typography.js` 또는 동등 파일):

```js
// Pretendard 기준 — 시안 ui_kits/mobile/MobileMemorial.jsx 라인 검증 완료
const Typography = {
  // ...기존...

  // 신규 5개
  eyebrow: {
    fontFamily: 'Pretendard',
    fontSize: 10,
    fontWeight: '500',
    lineHeight: 10,
    letterSpacing: 1.4,  // ≈0.14em on 10px
    textTransform: 'uppercase',
  },
  micro: {
    fontFamily: 'Pretendard',
    fontSize: 10,
    fontWeight: '400',
    lineHeight: 14,
  },
  bodyLong: {
    fontFamily: 'Pretendard',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 26,   // 1.85
    letterSpacing: -0.154,  // -0.011em on 14px
  },
  tabActive: {
    fontFamily: 'Pretendard',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 12,
  },
  tabInactive: {
    fontFamily: 'Pretendard',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 12,
  },
};
```

**적용 시 변경 파일**:
- `src/theme/typography.js` — 5개 토큰 추가
- `src/screens/MemorialDetailScreen.js` — 인라인 명시 → `...Typography.eyebrow` spread 형태로 교체
  - eyebrow ("MEMORIAL") → `Typography.eyebrow`
  - 통계 라벨 / 단위 → `Typography.micro`
  - 시간 텍스트 (메시지 카드) → `Typography.micro`
  - 삶 탭 본문 → `Typography.bodyLong`
  - 활성 탭 텍스트 → `Typography.tabActive`
  - 비활성 탭 텍스트 → `Typography.tabInactive`

**디자인 시스템 동기화**: 디자인 시스템 프로젝트의 `colors_and_type.css`에는 이미 Pretendard fluid type scale이 정의되어 있으나 위 5개 토큰명은 RN 전용으로 유지(웹/RN 토큰 분리 정책 따름).

---

## P1 — 검증만 필요 (기능 변경 없음)

### 3-4. SafeArea 처리 검증

**현재 상태**: `react-native-safe-area-context` 사용 금지 방침에 따라:
- Android: `StatusBar.currentHeight`로 navTop 계산
- iOS: `54` 고정

**검증 필요**:
- iOS notch 기기 (iPhone 12+, Dynamic Island 기기 14 Pro+) — NAV 원형 버튼이 status bar/notch와 겹치지 않는지
- iOS non-notch 기기 (SE 시리즈) — `54`가 과한 여백을 만들지 않는지
- Android `StatusBar.currentHeight` null 대응 (일부 기기에서 null 반환 사례 있음) — fallback 값 (예: `24`) 적용 여부 확인

**조치**:
- 위 3개 기기 그룹에서 스크린샷 캡처 후 비교
- 문제 발견 시: iOS는 기기별 분기(예: `Platform.isPad`, 화면 높이 기반 notch 추정) 또는 `54` → `Platform.OS === 'ios' ? (hasNotch() ? 54 : 24) : ...` 형태
- 문제 없으면: STEP 2 보고서에 "iOS 12+/SE/Android Pixel 검증 완료" 추가 후 클로즈

**보존**: `react-native-safe-area-context` 도입 금지 방침은 유지. 기존 방식 내에서 보강만.

---

### 3-5. 프로필 사진 fallback 체인 검증

**현재 상태**: `memorial.portrait_url → memorial.image_url → 기본 자산` 순으로 시도.

**검증 필요**:
- `portrait_url`만 있는 추모관 → 정상 표시
- `image_url`만 있는 추모관 → 정상 표시
- 둘 다 null인 추모관 → 기본 자산 표시 (현재 어떤 자산?)
- 둘 다 깨진 URL인 추모관 → onError 처리 후 기본 자산 fallback

**조치**:
- 기본 자산 확정: 디자인 시스템의 `assets/chrysanthemum.jpg` 또는 RN 앱 내 `assets/default-portrait.png` — 어느 것인지 명시
- `<Image>` 컴포넌트에 `onError` 핸들러 추가하여 깨진 URL 케이스 처리
- 4가지 케이스 실기기 스크린샷 첨부

**보존**: 시안의 사진 크기/위치/borderRadius/그림자 무변경.

---

## 진행 순서 (권장)

```
P0 ─┬─ 3-1 GuestbookCompose 라우트 결정 (옵션 B 추천)
    └─ 3-2 통계 API 임시 UX (옵션 B 추천)

P1 ─┬─ 3-3 Typography 토큰 5개 추가 + MemorialDetail 교체
    ├─ 3-4 SafeArea 검증 (3개 기기 그룹)
    └─ 3-5 프로필 사진 fallback 검증 (4개 케이스)
```

**각 항목은 독립 작업 단위**. 3-1 완료 → 보고 → 3-2 착수 → 보고 ... 순으로 진행.

---

## 산출물 형식 (각 항목별)

```
## 3-X. [항목명]

### 결정 사항
- 선택한 옵션: [A/B/C]
- 결정 이유: ...

### 변경 파일
- src/...
- src/...

### 전체 코드 (or diff)
[잘라먹기 금지]

### 검증 결과
- 실기기 b41 (APK XX.XMB) 확인:
  - 시나리오 1: ...
  - 시나리오 2: ...

### 시안 일치 (해당 시)
- [ ] ...
- [ ] ...

### 미해결 / 후속
- (있다면 STEP 4 후보로 명시)
```

---

## 절대 금지 (재확인)

- ❌ 비즈니스 로직 함수 변경 (`handleAddPhoto`, `handleDeletePhoto`, `handleShare`, `loadPhotos`, `onRefresh`)
- ❌ STEP 2에서 보존한 컴포넌트 변경 (SpringCell, buildLayout, Modal 사진 뷰어)
- ❌ `react-native-safe-area-context` 도입
- ❌ Reanimated, LayoutAnimation, 외부 네비 라이브러리 신규 도입
- ❌ HEX 직접 사용 (rgba 그림자 제외)
- ❌ MemorialDetailScreen 시안 일치 체크리스트 17개 중 어느 하나라도 깨뜨리기
- ❌ "이왕 고치는 김에" 범위 확장
- ❌ 잘라먹기 보고

---

## 11. 시작

**3-1부터 착수**. 옵션 B(`GuestbookScreen에 mode param 추가`) 구현 → 보고 후 3-2 진행.