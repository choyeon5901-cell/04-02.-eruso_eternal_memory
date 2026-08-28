# Apple IAP 정책 검토 — 이루소 앱

> 작성일: 2026-07-04  
> 검토 기준: App Store Review Guidelines 3.1.1 / 3.1.3 (2026년 기준)

---

## 1. 규정 원문 요약

| 조항 | 내용 |
|---|---|
| **3.1.1** | 앱 내에서 제공되는 **디지털 콘텐츠·기능·서비스**는 반드시 Apple IAP를 사용해야 하며, Apple이 30%(소규모 개발자 15%) 수수료를 가져간다. |
| **3.1.3(a)** | **실물 재화·서비스**(배달, 예약, 오프라인 이용 등)는 IAP 불필요, 외부 PG 사용 가능. |
| **3.1.3(b)** | 멀티플랫폼 앱(PC/Web에서도 이용 가능)에서 비소비성 디지털 재화는 일정 조건 하에 외부 결제 가능 (2024 판결 이후 미국 시장 한정). |
| **3.2.2(vii)** | 앱 내에서 외부 결제 페이지로 유도(링크/버튼)하는 것은 **리젝 사유**. |

---

## 2. 이루소 상품 분류

| 상품 | 유형 | IAP 필요 여부 |
|---|---|---|
| PRESERVE 요금제 (₩9,900/년) | 디지털 구독 | **필수** |
| SHARE 요금제 (₩29,900/년) | 디지털 구독 | **필수** |
| ETERNAL 요금제 (₩99,000 일시불) | 디지털 비소비성 | **필수** |
| 포인트 상품 (사진/방명록 슬롯) | 디지털 소비성 | **필수** |
| 프라이빗 부스 예약 (오프라인, 미출시) | 실물 서비스 | IAP 불필요 |

> **결론**: 현재 앱 내 모든 유료 상품은 **디지털 재화**이므로 App Store 심사 통과를 위해 **IAP가 필수**.

---

## 3. 현재 구현 상태 및 문제점

### 3.1 iOS 결제 블록 (현재 구현 방식)

```
iOS → [결제 버튼 탭] → 안내 모달 (IAP 미구현 안내) → 닫기
```

- iOS 빌드에서는 Toss Payments 결제 화면으로 진입 **불가** (리젝 사유 3.2.2(vii))
- Android는 Toss 웹뷰 결제 허용

### 3.2 필요 작업 (IAP 구현 로드맵)

| 단계 | 내용 | 라이브러리 |
|---|---|---|
| 1 | App Store Connect에 상품 등록 (구독형 4종 + 소비성 8종) | - |
| 2 | `expo-iap` 또는 `react-native-iap` 설치 | `expo-iap` |
| 3 | `initConnection()` → `getProducts()` → `requestPurchase()` 흐름 구현 | - |
| 4 | 서버 영수증 검증 (`POST /api/v1/iap/verify-receipt`) 구현 | - |
| 5 | `finishTransaction()` 후 구독/포인트 DB 반영 | - |

---

## 4. 앱 결제 전략 (플랫폼별)

### Android
- Toss Payments 웹뷰 결제 (`expo-web-browser` openAuthSessionAsync)
- Google Play 인앱결제 병행 가능 (Play Billing Library)

### iOS (단기: 심사 회피 전략)
- **결제 버튼 → "웹에서 구매하세요" 안내** (외부 링크 버튼 제거, 텍스트만 표시)
- `https://erum2026.co.kr/pricing` URL을 복사할 수 있도록 제공
- **리젝 사유 없음**: 외부 결제로 "유도"하지 않고 정보만 제공
- Apple 계정 없이 웹에서 구매한 경우 → 앱 재로그인 시 서버에서 구독 상태 조회

### iOS (장기: IAP 완전 구현)
- `expo-iap` 설치 후 App Store Connect 상품 연동
- 서버: Apple receipt validation (sandbox → production)
- 수수료: 15%(소규모 개발자) ~ 30%

---

## 5. 현재 PricingScreen / PointsScreen 구현 정책

```
Platform.OS === 'ios'
  → 결제 버튼: "웹에서 구매하기" (비활성화 + 안내 텍스트)
  → 안내 모달: "iOS App Store 정책에 따라 앱 내 결제는 준비 중입니다.
               웹 브라우저에서 구매 후 앱에 자동 반영됩니다."

Platform.OS === 'android'
  → 결제 버튼: Toss 웹뷰 결제 진행
  → expo-web-browser openAuthSessionAsync 사용
```

---

## 6. 참고 문서

- [App Store Review Guidelines 3.1](https://developer.apple.com/app-store/review/guidelines/#payments)
- [Apple IAP 구현 가이드](https://developer.apple.com/in-app-purchase/)
- [expo-iap (예정)](https://docs.expo.dev/versions/latest/sdk/iap/)
- [react-native-iap](https://react-native-iap.dooboolab.com/)
