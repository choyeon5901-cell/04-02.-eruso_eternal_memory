# 이루소 요금제·포인트 시스템 구현 프롬프트 (Claude용)

> 이 문서는 이루소(eruso) 웹/앱에 **요금제 4단계 + 포인트 개별 구매 시스템**을
> 실제 프로덕트에 반영할 때 Claude(또는 다른 AI 개발자)에게 넘길 프롬프트 모음입니다.
>
> **핵심 원칙:**
> - 한 번에 모두 넘기면 누락이 반드시 생기므로 **Phase 단위로 순차 진행**
> - 각 Phase는 앞 Phase 완료 후 다음으로 넘어감
> - 각 Phase 끝에 반드시 **Acceptance Criteria(수용 기준)** 를 확인

---

## 📋 전체 Phase 개요

| Phase | 제목 | 예상 범위 | 선행 조건 |
|---|---|---|---|
| **Phase 1** | 데이터 모델 & 정책 정의 | DB 스키마 / 상수 정의 | — |
| **Phase 2** | 백엔드 API — 요금제 조회 & 구독 | Plans, Subscriptions API | Phase 1 |
| **Phase 3** | 백엔드 API — 포인트 충전 & 사용 | Points wallet, transactions, PG 연동 | Phase 1, 2 |
| **Phase 4** | 웹 프론트엔드 — 요금제/포인트 화면 | Next.js/React (또는 기존 스택) | Phase 2, 3 |
| **Phase 5** | 앱 프론트엔드 — 요금제/포인트 화면 | RN/Flutter (또는 기존 스택) | Phase 2, 3 |
| **Phase 6** | 사용량 게이트 & 자동 차감 로직 | 업로드/방명록 등록 시 hook | Phase 3 |
| **Phase 7** | 관리자 도구 · 정산 · 감사 | Admin CMS | Phase 3 |
| **Phase 8** | QA / 시나리오 테스트 | 자동화 + 수동 시나리오 | 전체 |

> **⚠️ 프롬프트를 넘길 때는 반드시 아래 "공통 컨텍스트" 를 상단에 붙여서 함께 전달하세요.**

---

## 🧭 공통 컨텍스트 (모든 Phase 프롬프트에 매번 포함)

```text
[프로젝트]
- 서비스명: 이루소 (eruso · eternal memory) — AI 기반 초개인화 디지털 추모 서비스
- 브랜드 톤: 존중하되 무겁지 않게, 경어체(~합니다/해 주세요), 이모지 금지
- 색상: Navy #304D73(Primary) / Gold #C7A65B(CTA) / Lavender #A68EC7 / Cream #FAF8F5
- 폰트: Pretendard Variable
- 아이콘: Phosphor Icons (light/regular/bold/fill)

[요금제 정책 요약 — 반드시 이 스펙을 그대로 사용, 임의 변경 금지]
1) 무료(FREE) — 0원, 평생 무료
   - 추모공간 1개, 사진 1장, 영상 1컷, 방명록 5건
   - 자동백업/공동운영/기일알림 없음
   - 초과 시 포인트로 개별 구매

2) 기억의 보존(PRESERVE) — 9,900원/년 (월 825원)
   - 추모공간 5개, 사진 20장, 영상 1컷, 방명록 1,000건
   - 자동백업 O, 공동운영 X, 기일알림 X

3) 기억의 공유(SHARE) — 29,900원/년 (가족 3인 분담시 월 약 831원) ★POPULAR
   - 추모공간 10개, 사진 100장, 영상 1컷, 방명록 10,000건
   - 자동백업 O, 공동운영 O, 기일알림 O
   - 디지털 헌화 / 추모음악 O
   - 가족 초대 시 1개월 무료 연장

4) 기억의 영속(ETERNAL) — 99,000원 (4년 이용 무료)
   - 추모공간 100개, 사진 1,000장, 영상 1컷, 방명록 50,000건
   - 상위 모든 기능 포함 + 데이터 전체 다운로드 보장 + 우선 고객 지원 + 신규 기능 최우선

[포인트 개별 구매 스펙]
- 1 포인트 = 1원, 유효기간 1년
- 사진 추가: 1장(50원) / 10장(500원) / 50장(2,500원) / 100장(5,000원)
- 방명록 확장: 10건(100원) / 100건(1,000원) / 1,000건(2,000원) / 10,000건(5,000원)
- 결제 즉시 지급, 결제 방식: 신용카드/카카오페이/네이버페이/휴대폰
- 만료 30일 전 알림 발송

[디자인 참고 파일]
- ui_kits/web/ScreenPricing.jsx — 요금제 비교 화면 참조 구현 (React)
- ui_kits/web/ScreenPoints.jsx — 포인트 충전/내역 화면 참조 구현 (React)
- colors_and_type.css — 디자인 토큰
- README.md — 브랜드/보이스/톤 가이드
```

---

# Phase 1 · 데이터 모델 & 정책 상수 정의

## 🎯 Goal
요금제, 포인트, 사용량 카운터를 표현할 **DB 스키마와 상수 파일**을 정의합니다.
이 Phase에서는 **코드는 만들지 않고, 마이그레이션과 상수 파일만** 만듭니다.

## 📥 Input to Claude
> 위 [공통 컨텍스트] 전문을 상단에 붙임 + 아래 지시사항

## ✅ Tasks
1. `db/migrations/` 에 다음 테이블 마이그레이션 파일 작성:
   - `plans` — 요금제 마스터 (id, code[FREE|PRESERVE|SHARE|ETERNAL], name, price_krw, period_days, features_json, sort_order, active)
   - `user_subscriptions` — 사용자별 활성 구독 (id, user_id, plan_code, started_at, expires_at, auto_renew, source[paid|invite_bonus|admin_gift], status)
   - `subscription_history` — 구독 변경 이력 (before/after, changed_at, reason)
   - `point_wallets` — 사용자별 포인트 지갑 (user_id PK, balance, updated_at)
   - `point_transactions` — 포인트 거래 로그 (id, user_id, type[charge|use|expire|refund|admin], amount, balance_after, related_entity_type, related_entity_id, memo, created_at)
   - `point_charge_orders` — 결제 원장 (order_id, user_id, product_code, amount_krw, points, pg_provider, pg_tx_id, status[pending|paid|failed|refunded], paid_at, created_at)
   - `point_expiry_schedule` — 만료 예정 포인트 (id, user_id, points, expires_at, consumed[bool])
   - `usage_counters` — 추모관별 사용량 카운터 (memorial_id, photo_used, photo_free_limit, guestbook_used, guestbook_free_limit, video_used, updated_at)

2. `constants/pricing.ts` (또는 프로젝트 언어에 맞는 파일) 작성:
   ```ts
   export const PLAN_CODES = ['FREE', 'PRESERVE', 'SHARE', 'ETERNAL'] as const;
   export const PLANS = { FREE: {...}, PRESERVE: {...}, SHARE: {...}, ETERNAL: {...} };
   export const POINT_PRODUCTS = {
     PHOTO_1: { unit: 'photo', quantity: 1, price: 50 },
     PHOTO_10: { unit: 'photo', quantity: 10, price: 500 },
     // ... 사진 4종 + 방명록 4종
   };
   export const POINT_EXPIRY_DAYS = 365;
   ```

3. `docs/pricing-policy.md` 작성 — 정책 원문(위 공통 컨텍스트 요금제 스펙)을 그대로 옮겨 개발자 레퍼런스로 보관.

## 🎯 Acceptance Criteria
- [ ] 8개 테이블 마이그레이션 파일 존재, 로컬 DB에 실행 성공
- [ ] `PLANS` 상수에 4개 요금제가 정확한 가격/한도로 정의됨
- [ ] `POINT_PRODUCTS` 에 8개 상품이 정의됨
- [ ] `docs/pricing-policy.md` 존재
- [ ] **아직 API/UI는 만들지 않았음** (다음 Phase에서 진행)

## ❌ DO NOT
- API 라우트, 컨트롤러, UI 컴포넌트를 이 Phase에서 만들지 말 것
- 스키마에 정책에 없는 필드(예: "코인", "티어 뱃지" 등)를 추가하지 말 것
- 가격을 정책과 다르게 임의로 변경하지 말 것

---

# Phase 2 · 백엔드 API — 요금제 조회 & 구독

## 🎯 Goal
요금제 목록을 프론트가 조회하고, 사용자가 요금제를 **구독/변경/취소**할 수 있는 API 완성.

## 📥 Input to Claude
> [공통 컨텍스트] + Phase 1 완료된 스키마 파일 경로 첨부

## ✅ Tasks
1. **엔드포인트 구현**
   - `GET /api/v1/plans` — 요금제 4개 반환 (features 포함, 정렬)
   - `GET /api/v1/me/subscription` — 현재 사용자의 활성 구독 반환 (없으면 FREE)
   - `POST /api/v1/me/subscription` — 요금제 결제 시작
     - body: `{ plan_code, payment_method }`
     - 응답: PG 결제창 URL 또는 결제 세션
   - `POST /api/v1/me/subscription/confirm` — PG 콜백 후 구독 활성화
     - body: `{ order_id, pg_tx_id, signature }`
   - `PATCH /api/v1/me/subscription` — 하위/상위 요금제 변경 (일할 정산)
   - `DELETE /api/v1/me/subscription` — 자동 갱신 해제

2. **비즈니스 로직**
   - `expires_at = started_at + period_days` (ETERNAL은 4년)
   - 요금제 변경 시 남은 일수 일할 정산 → 포인트 환급 or 결제
   - `SHARE`/`ETERNAL`은 가족 초대 시 자동 1개월 연장 hook (별도 이벤트 발행만, 실제 초대 로직은 이후 Phase)
   - 만료 D-30/D-7/D-1 알림 스케줄러 등록

3. **PG 연동 (Toss Payments 또는 지정된 PG)**
   - `payments/toss.ts` — Toss Payments 결제 위젯 세션 생성 + 서명 검증
   - 결제 실패/취소 시 `point_charge_orders.status = failed` 로 마감
   - 웹훅 서명 검증 필수

4. **테스트**
   - 유닛 테스트: 일할 정산 계산기, 만료일 계산기
   - 통합 테스트: 무료 → 보존 결제 성공 시나리오, 결제 실패 시나리오

## 🎯 Acceptance Criteria
- [ ] Postman/curl로 5개 엔드포인트 응답 확인
- [ ] `GET /api/v1/plans` 응답이 UI 요구 필드(name, priceLabel, priceSub, features[], popular, premium) 모두 포함
- [ ] 결제 성공 시 `user_subscriptions` 레코드 생성, `subscription_history` 로그 기록
- [ ] 요금제 변경 시 일할 정산 금액이 로그에 남음
- [ ] 자동 갱신 해제 시 `auto_renew=false`, `expires_at`은 유지

## ❌ DO NOT
- 결제 완료 처리를 프론트에서 트리거하지 말 것 → **반드시 PG 서버 웹훅 기반**
- FREE 요금제를 위해 결제창을 띄우지 말 것 (즉시 활성화)
- 하위 요금제 변경 시 즉시 다운그레이드하지 말 것 → 현재 기간 만료 후 반영

---

# Phase 3 · 백엔드 API — 포인트 지갑 & 충전 & 사용

## 🎯 Goal
포인트 지갑 시스템 완성. 충전(결제 원장), 사용(차감), 만료(스케줄러), 환불까지 커버.

## 📥 Input to Claude
> [공통 컨텍스트] + Phase 1, 2 산출물

## ✅ Tasks
1. **엔드포인트**
   - `GET /api/v1/me/points` — 잔액 + 이번 달 충전/사용/만료예정 요약
   - `GET /api/v1/me/points/history` — 거래 내역 (커서 페이지네이션, type 필터, 기간 필터)
   - `GET /api/v1/points/products` — 8개 포인트 상품 목록
   - `POST /api/v1/me/points/charge` — 포인트 충전 결제 시작
     - body: `{ product_code, payment_method }`
   - `POST /api/v1/me/points/charge/confirm` — PG 콜백 후 포인트 지급
   - `POST /api/v1/me/points/use` (내부용) — 사진 업로드/방명록 등록 시 호출
     - body: `{ amount, related_entity_type, related_entity_id, memo }`
     - **원자적(atomic) 차감** — 트랜잭션 잠금 필수
     - 잔액 부족 시 `PointsInsufficientError` 반환

2. **비즈니스 로직**
   - 충전 성공 시 `point_wallets.balance += amount`, `point_transactions.type=charge`, `point_expiry_schedule` 추가
   - 사용 시 **FIFO 만료 순서**로 차감 (먼저 만료될 포인트 우선 소진)
   - 매일 새벽 만료 스케줄러: `expires_at < now && consumed=false` → 강제 차감 + type=expire 로그
   - 환불(admin): `type=refund`, 원본 트랜잭션과 링크

3. **관찰성**
   - 모든 point_transactions 는 `balance_after` 를 함께 저장 (감사)
   - Sentry/Datadog: 잔액 음수 되는 경우 강제 알림

## 🎯 Acceptance Criteria
- [ ] 충전 → 잔액 증가, history에 charge 이벤트
- [ ] 사용 → 잔액 감소, balance_after 정확
- [ ] 만료 스케줄러 dry-run 성공 (테스트 케이스로 만료 시간 앞당김)
- [ ] 동시성 테스트: 잔액 100P에서 60P 사용을 3번 동시 요청 → 정확히 1건 성공, 2건 실패
- [ ] `GET /api/v1/me/points` 응답에 대시보드가 필요한 필드 모두 포함

## ❌ DO NOT
- 포인트 사용을 프론트에서 직접 wallet 업데이트하는 방식 금지 (반드시 서버 API)
- `point_transactions` 를 update/delete 하지 말 것 → append-only
- 잔액을 반올림 처리하지 말 것 (1P 단위 정수)

---

# Phase 4 · 웹 프론트엔드 — 요금제 & 포인트 화면

## 🎯 Goal
`ui_kits/web/ScreenPricing.jsx` 와 `ScreenPoints.jsx` 를 실제 프로덕션 코드베이스(Next.js 등)에 이식.

## 📥 Input to Claude
> [공통 컨텍스트]
> 참조 구현 파일:
> - `ui_kits/web/ScreenPricing.jsx`
> - `ui_kits/web/ScreenPoints.jsx`
> - `ui_kits/web/EruShared.jsx` (재사용 컴포넌트)
> - `colors_and_type.css`

## ✅ Tasks
### 4-1. 요금제 화면 (`/pricing`)
1. 히어로 — "함께 오래 기억할 수 있도록" + 골드 divider
2. 4-플랜 카드 그리드 (`GET /api/v1/plans` 응답 기반)
   - `SHARE` 는 골드 테두리 + POPULAR 배지 + translateY(-8px)
   - `ETERNAL` 은 다크 네이비 그라디언트
   - 각 카드 하단 CTA → `POST /api/v1/me/subscription` 트리거 후 PG 결제창
3. 상세 비교표 (CompareTable) — 16개 항목, 그룹핑(공간/미디어/운영/감성/혜택)
4. 포인트 개별 구매 안내 섹션 — 사진 2×4 그리드, 방명록 2×4 그리드
5. FAQ 아코디언 5개

### 4-2. 포인트 화면 (`/points`)
1. 상단 요약: 다크 네이비 카드에 보유 포인트 + 3분할(사용/충전/만료예정)
   - `GET /api/v1/me/points` 실시간 조회
2. 우측: 현재 요금제 + 상위 요금제 upsell 배너
3. 탭: 충전 / 사용 내역
4. 충전 탭:
   - 사진 카테고리 4옵션 + 방명록 카테고리 4옵션
   - 선택 시 우측 sticky 결제 요약 카드 갱신
   - 결제 수단 4종
   - 결제 CTA → `POST /api/v1/me/points/charge` → PG 결제창
5. 사용 내역 탭:
   - 필터(전체/충전/사용/만료)
   - 내역 다운로드(CSV) 버튼
   - 커서 페이지네이션 "더 보기"

### 4-3. 공통 작업
- 로딩 상태: shimmer/스켈레톤 (스피너 금지 — README 톤)
- 에러 상태: "잠시 후 다시 시도해 주세요" (경어체)
- 결제 성공 후 리다이렉트: `/subscription/success` 또는 `/points/success`
- 잔액 부족 배너: 사진 업로드 실패 시 → 포인트 화면 CTA
- 접근성: 모든 CTA에 aria-label, 카드에 role="article", 탭에 role="tab"

## 🎯 Acceptance Criteria
- [ ] 참조 구현과 시각적으로 동일 (여백/색상/타이포/그림자)
- [ ] Lighthouse: 접근성 ≥ 95, LCP < 2.5s
- [ ] 모바일(390px) 반응형 — 4-플랜 그리드는 세로 스택
- [ ] 결제 흐름 e2e 성공 (테스트 PG 키)
- [ ] 브라우저 호환성: Chrome/Safari/Edge 최근 2버전

## ❌ DO NOT
- 이모지 사용 금지 (🎉, ✅, 😊 등)
- 보라/마젠타 그라디언트 금지
- 명령형 카피 금지 ("확인하세요" → "확인해 주세요")
- 참조 구현에 있는 톤/문구를 임의로 마케팅 톤으로 바꾸지 말 것

---

# Phase 5 · 앱 프론트엔드 — 요금제 & 포인트 화면 (모바일)

## 🎯 Goal
iOS/Android 앱(React Native 또는 Flutter)에 동일한 화면 이식.

## 📥 Input to Claude
> [공통 컨텍스트] + Phase 4의 웹 구현 (재사용 가능한 로직 참조)

## ✅ Tasks
1. **화면 구성**
   - `PricingScreen` — 4-플랜을 **세로 스택**으로 표시 (모바일 최적화)
     - POPULAR/PREMIUM 카드는 확대(1.02x) + 우측 상단 배지
     - 스크롤 시 상단에 sticky "요금제 선택" 헤더
   - `PointsScreen` — 상단 잔액 카드 + 탭(충전/내역)
     - 옵션은 2×4 그리드로 유지
     - 하단 sticky 결제 CTA 바
2. **결제 연동**
   - iOS: Apple **인앱결제(IAP)** 필수 여부 검토 필요
     - 디지털 재화 → IAP 강제 (Apple 30% 수수료)
     - 실물/오프라인 서비스(예: 프라이빗 부스 예약)는 외부 결제 가능
     - **주의**: 요금제/포인트는 디지털 재화이므로 IAP 규정 확인
   - Android: PG(Toss) 웹뷰 결제 또는 인앱결제 병행
3. **상세 비교표**: 모바일에서는 가로 스크롤 테이블 or 아코디언 카드로 변환
4. **딥링크**
   - `iruso://pricing` → PricingScreen
   - `iruso://points` → PointsScreen
   - 잔액 부족 알림 push 탭 시 PointsScreen 진입
5. **오프라인 대응**: 잔액은 마지막 조회 값을 캐싱, 결제/사용은 온라인 필수

## 🎯 Acceptance Criteria
- [ ] iOS/Android 실기기 결제 e2e 성공
- [ ] 세이프 에어리어 대응 (노치/홈 인디케이터)
- [ ] 딥링크 5개 흐름 검증
- [ ] Apple IAP 정책 검토 완료 (문서화)

## ❌ DO NOT
- iOS에서 웹 결제 URL을 앱 내 웹뷰로 열지 말 것 (Apple 리젝 리스크)
- Push 알림에 이모지 사용 금지
- 앱 스토어 스크린샷에 실제 가격 표기 시 정책 가격과 다르지 않도록

---

# Phase 6 · 사용량 게이트 & 자동 차감 로직

## 🎯 Goal
사진 업로드, 방명록 등록, 추모관 생성 시점에 **한도 체크 → 초과 시 포인트 차감 or 차단** 로직.

## 📥 Input to Claude
> [공통 컨텍스트] + Phase 1~3 산출물

## ✅ Tasks
1. **`checkAndConsume(userId, memorialId, action)` 서비스 함수 작성**
   - action: `PHOTO_UPLOAD` | `GUESTBOOK_POST` | `MEMORIAL_CREATE`
   - 흐름:
     1. 사용자의 활성 구독 조회 → 요금제 한도 계산
     2. `usage_counters` 조회 → 현재 사용량
     3. **한도 이내** → 카운터 증가, 성공
     4. **한도 초과 + 요금제가 개별 구매 허용(사진, 방명록)** → 포인트 차감(FIFO) → 성공
     5. **한도 초과 + 개별 구매 불가(추모공간 개수)** → `LimitExceededError` → 프론트가 요금제 업그레이드 유도
     6. **포인트 부족** → `PointsInsufficientError` → 프론트가 포인트 충전 유도

2. **적용 지점**
   - `POST /api/v1/memorials/{id}/photos` — 사진 업로드
   - `POST /api/v1/memorials/{id}/guestbook` — 방명록 등록
   - `POST /api/v1/memorials` — 추모관 생성

3. **UI 대응 (Phase 4/5와 연동)**
   - 429/402 에러 응답 시 프론트에서 알맞은 모달 표시:
     - "사진 20장 무료 한도를 모두 사용했습니다. 1장 추가 시 50P가 차감됩니다. 계속하시겠어요?"
     - 확인 시 재요청 → 자동 차감

4. **감사 로그**
   - 모든 자동 차감은 `point_transactions.related_entity_type` 에 원 자원 링크

## 🎯 Acceptance Criteria
- [ ] 무료 사용자가 사진 2장 업로드 시: 1장 무료, 2장째는 포인트 50P 자동 차감 (사전 확인 모달 후)
- [ ] SHARE 사용자가 방명록 10,001번째 등록 시: 자동 포인트 차감 or 요금제 안내
- [ ] 추모관 100개 이상 생성 시도: 무조건 차단 + ETERNAL 안내
- [ ] 동시성: 마지막 한 장 자리에 3명 동시 업로드 → 1명만 성공

## ❌ DO NOT
- 자동 차감을 사전 확인 없이 실행하지 말 것 (반드시 확인 모달)
- 프론트에서만 한도 체크하지 말 것 (반드시 서버 검증)
- 실패 시 사용자에게 stack trace 노출 금지

---

# Phase 7 · 관리자 도구 · 정산 · 감사

## 🎯 Goal
CS/재무팀이 사용할 관리자 도구.

## 📥 Input to Claude
> [공통 컨텍스트] + Phase 1~6 산출물

## ✅ Tasks
1. **관리자 화면 (`/admin`)**
   - 사용자 검색 → 구독/포인트 잔액/거래 내역 조회
   - 관리자 포인트 지급/차감 (사유 필수 입력 → `type=admin`)
   - 요금제 수동 부여 (프로모/CS 이슈 보상 → `source=admin_gift`)
   - 환불 처리 UI (원 결제 조회 → 환불 → 포인트 회수)
2. **월간 정산 리포트**
   - `GET /admin/reports/settlement?month=2026-07`
   - 요금제 매출 / 포인트 매출 / 환불 / 순매출 / PG 수수료
   - CSV 다운로드
3. **알림 발송 상태**
   - 만료 D-30/7/1 알림 발송 여부 조회

## 🎯 Acceptance Criteria
- [ ] 관리자가 사용자 A에게 1,000P 지급 → history 반영, memo 저장
- [ ] 월간 정산 CSV 다운로드, 합계가 DB 원장과 일치
- [ ] 환불 처리 시 관련 포인트 자동 회수

## ❌ DO NOT
- 관리자 액션을 append-only 로그 없이 처리하지 말 것
- 감사자(auditor) 계정에 write 권한 부여 금지

---

# Phase 8 · QA 시나리오

## 🎯 Goal
릴리즈 전 반드시 통과해야 하는 e2e 시나리오.

## ✅ 필수 시나리오
1. **가입 → 무료 사용 → 한도 초과 → 포인트 충전 → 재시도 성공**
2. **무료 → 기억의 보존 결제 → 즉시 활성화 → 사진 20장 업로드 가능**
3. **기억의 공유 결제 → 가족 초대 → 초대 수락 → 1개월 자동 연장 확인**
4. **기억의 영속 결제 → 4년 만료일 확인 → D-30 알림 수신**
5. **요금제 변경 (SHARE → PRESERVE) → 남은 일수 일할 환불 → 다음 결제일에 적용**
6. **결제 실패 시 재시도 → 중복 청구 없음**
7. **PG 웹훅 지연 도착 시 idempotency 보장**
8. **포인트 만료 스케줄러 → 예정된 만료 포인트 정확히 소진**
9. **동시성**: 잔액 부족한 상태에서 다중 사용 → 잔액 음수 방지
10. **접근성**: 스크린리더로 요금제/포인트 화면 탐색 가능

## ❌ 릴리즈 차단 조건
- 결제 성공했으나 구독/포인트 미지급된 사례 1건이라도 존재
- 잔액 음수 케이스 발견
- Apple IAP 정책 미검토
- 개인정보/결제정보 로그에 평문 저장

---

## 🔁 프롬프트 사용법

각 Phase마다 아래 템플릿으로 Claude에게 지시하세요:

```text
[공통 컨텍스트 전문 붙여넣기]

이번 작업은 Phase N — {제목} 입니다.
아래 Tasks 를 순서대로 수행하고, 완료 후 Acceptance Criteria 를 
스스로 체크리스트로 검증한 결과를 함께 보고해 주세요.

{해당 Phase Tasks 붙여넣기}

주의: 
- {DO NOT 목록} 을 위반하지 마세요.
- 이전 Phase 산출물을 임의로 변경하지 마세요.
- 정책 스펙(가격/한도)은 절대 임의로 수정하지 마세요.
```

## 📌 팁
- **Phase를 넘길 때마다 새 대화 세션**에서 시작하면 컨텍스트 오염을 막을 수 있습니다.
- Phase 완료 시 반드시 **Acceptance Criteria 체크리스트**를 답변으로 요구하세요.
- 애매한 요구는 "정책 원문에 없으면 진행 전에 질문해 주세요" 라고 명시하세요.
