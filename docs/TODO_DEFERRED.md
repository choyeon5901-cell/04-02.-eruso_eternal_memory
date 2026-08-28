# 이루소 — 현 마이그레이션 범위 밖 작업 (별도 스프린트)

> 작성일: 2026-06-29  
> 현재 디자인 시스템 v0.2 마이그레이션 작업에서 의도적으로 제외된 항목입니다.

---

## 🖼️ AI 생성 이미지 교체 (운영 전 필수)

**현황**: `frontend/public/assets/` 및 `eruso_app/src/assets/`에 있는 배경·템플릿 이미지는 모두 AI 생성물입니다.

**해야 할 일**:
- `bg-bokeh-candles.jpg` — 촛불 보케 배경 → 라이선스 명확한 사진으로 교체
- `bg-memorial-park.jpg` — 추모공원 배경 → 실제 협약 추모공원 사진 또는 구매 스톡 이미지로 교체
- `chrysanthemum.jpg` — 흰 국화 → 저작권 명확한 사진으로 교체
- `template-classic/modern/garden/minimal.jpg` — 4종 템플릿 썸네일 → 실제 추모관 UI 스크린샷 또는 구매 이미지로 교체

**담당**: 운영팀 / 디자인팀  
**시점**: 서비스 공개(Public Launch) 전 필수 완료  
**참고**: 핸드오프 README "Assets" 섹션 경고 사항

---

## 💳 결제 게이트웨이 연동 (별도 결제 Sprint)

**현황**: `PlanScreen.js` (앱)의 CTA는 `alert()`으로만 처리되며, 부스 예약 결제(`ScreenPayment.jsx` 디자인 참조)는 UI 미구현 상태입니다.

**해야 할 일**:
- 결제 게이트웨이 선택: **PortOne** 또는 **토스페이먼츠** (둘 다 한국 PG사 표준)
- 웹: `PaymentPage.js` 신규 생성 (`ScreenPayment.jsx` 디자인 반영)
- 앱: Google Play Billing (인앱결제) 또는 외부 결제 링크 방식 결정
- 구독 상태 관리 DB 테이블 설계 (`user_subscriptions`, `payments`)
- 환불 정책 정의 및 UI 반영 (`ScreenPayment.jsx`의 환불 정책 표 참조)
- Webhook 처리 (결제 완료 → 서버 상태 업데이트)

**담당**: 백엔드 + 프론트엔드 공동  
**시점**: 유료 플랜 출시 전  
**설계 참고**: `docs/design/2026-06-29_design_handoff_eruso_platform_v0.2/web_platform/ScreenPayment.jsx`

---

## 🔔 푸시 알림 (추모 일정 리마인더)

**해야 할 일**:
- 49재, 백일, 기일 등 추모 일정 기반 FCM(Android) / APNs(iOS) 푸시 알림
- `expo-notifications` 설정 (현재 미설치)
- 백엔드 알림 스케줄러 구현

**시점**: 앱 정식 출시 후 v1.1

---

## 🌐 다국어 지원 (i18n)

**해야 할 일**:
- 현재 한국어 only → 영어/중국어 지원 시 `react-i18next` 도입
- 추모 맥락 특수 용어 번역 가이드라인 필요

**시점**: 해외 확장 결정 후

---

_이 파일은 개발팀이 주기적으로 검토하여 우선순위를 재조정하세요._
