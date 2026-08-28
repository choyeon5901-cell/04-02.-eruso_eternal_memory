# MVP_v1.0 (동의어: MVP_1.0)

| 항목 | 값 |
|---|---|
| 버전 | **MVP_v1.0** / **MVP_1.0** |
| Git 태그 | `MVP_v1.0`, `MVP_1.0` (동일 커밋) |
| 기준 브랜치 | `release/v0.2-migration` |
| 기록 목적 | 이후 *「MVP_1.0으로 롤백」* 요청 시 이 스냅샷으로 복구 |
| 비고 | 날짜 기준이 아님. 버전명만 사용 |

---

## 한 줄 요약

디지털 추모관 웹·백엔드·앱·키오스크를 묶어 **유료/무료 정책·고인 미디어·공개 추모관 UX**까지 포함한 첫 MVP 기준선.

---

## 포함 범위 (제품)

### 요금·구독·쓰기 잠금
- FREE 3개월(90일) 체험 후 **열람 유지 / 쓰기 잠금** → 유료 업그레이드 유도
- `SubscriptionExpiredError` / HTTP `403 SUBSCRIPTION_EXPIRED`
- 구독 GET이 만료 FREE를 자동 재발급하지 않음
- 사진·BGM·배경영상·고인미디어·복원·룸 이미지 등 쓰기 경로에 writable gate
- 프론트: 만료 배너·`UsageGateModal`·요금 페이지 유도

### 고인 영상 (공개 추모관)
- 인히어로 패널 + 전체화면 (CSS, 브라우저 Fullscreen API 미사용)
- **단일 body 포털** — 전체화면↔복구·리사이즈 시에도 재생 이어감
- 크기 조절: 상하좌우 + 모서리
- 작은 화면 절대 상한(900px)·과한 min 제거 → 히어로 폭 기준만 제한
- YouTube 하단 과도 크롭 완화

### 영정사진
- 드래그 이동: 고정 여백(8%/10%) 제거 → **틀이 히어로 가장자리까지** 이동

### 고인 미디어(업로드)
- 요금제 잠금: FREE 포함 전 플랜 허용 (만료 구독은 writable gate로 차단)

### 회원가입
- 로그인 ID 중복확인 API + 가입 UI 필수 확인

### 공개/비공개·일촌 (정책 정리)
- `is_public=false`는 공개 목록 숨김; URL+고인정보 게이트
- 로그인 사용자는 게이트 자동 통과
- 일촌은 열람 ACL이 아님 (관계·알림·공유)

### 그 외 MVP에 포함된 주요 축
- 포인트·구독·Toss 결제 연동, 플랜 한도(사진/영상 등)
- AI 사진 복원 잡/워커
- 부고(funeral notice)·일촌·기일 알림
- 추모관 RAG/AI, BGM 트랙, 배경 영상 멀티 슬롯
- 키오스크 STT/NLP, 앱(eruso_app) OneUI·요금/앨범 흐름
- 관리자 UI 컴포넌트·상담·통계·배정 등

---

## 주요 코드·문서 앵커

| 영역 | 경로 |
|---|---|
| 공개 추모관 UX | `frontend/src/pages/MemorialPublicView.js` |
| 구독 직렬화·FREE 재발급 차단 | `backend/app/services/pricing/subscription_service.py` |
| 쓰기 게이트·만료 | `backend/app/services/pricing/usage_gate_service.py` |
| 구독 API | `backend/app/api/v1/subscription.py` |
| 사용량 API | `backend/app/api/v1/usage.py` |
| 고인 미디어 API | `backend/app/api/deceased_media.py` |
| 로그인 ID 중복 | `backend/app/api/auth.py` → `GET /api/auth/check-login-id` |
| 가입 UI | `frontend/src/pages/SignupPage.js` |
| 요금 정책 메모 | `docs/01. 가격정책/pricing-policy.md` |
| DB 마이그레이션 | `backend/db/migrations/001` … `034_*` |

---

## 커밋에 넣지 않은 것 (의도적 제외)

롤백 태그에는 **시크릿·로컬 런타임**을 넣지 않음.

- `*.env` 실값 (`backend/.env.social`, `docs/.env`, `frontend/.env`, Replicate `.env` 등)
- `__pycache__`, `backend/logs/*`, `backend/db_data/*`, `backend/uploads/*`
- 키오스크 `debug-audio/*.webm`, `frontend/*.log`, gradle lock 잡파일

로컬 `.env`는 롤백 후 다시 맞춰야 할 수 있음.

---

## 롤백 시 확인

1. `docs/versions/MVP_v1.0.md` 이 문서와 태그 메시지 일치 여부
2. `git rev-parse MVP_v1.0` == `git rev-parse MVP_1.0`
3. 프론트 공개관: 고인영상 FS 전환 시 재생 유지 / 영정 가장자리 이동
4. FREE 만료 계정: 읽기 OK, 사진 업로드 등 쓰기 → 업그레이드 유도
