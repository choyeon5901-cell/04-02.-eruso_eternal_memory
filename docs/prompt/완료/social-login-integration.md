# 🔐 개선 요청: 소셜 로그인 통합 (글로벌 서비스 대응)

## 📋 프로젝트 개요

이루소(erum2026.co.kr) 추모 서비스를 **전 세계 대상 글로벌 서비스**로 확장하기 위한 소셜 로그인 통합 요청.

**핵심 요구사항:**
- 국내 사용자용: Kakao, Naver
- 글로벌 사용자용: Google, Apple, Facebook, X(Twitter)
- 지역 확장 대비: LINE(일본/대만/태국), WeChat(중국), Microsoft(엔터프라이즈)
- 이메일 회원가입/로그인 병행 지원

**대상 플랫폼:**
- 모바일 앱 (iOS, Android)
- 웹 (공개 추모관 및 관리자)

---

## 🎯 개선 목표

1. **지역별 최적 로그인 옵션** 제공으로 진입 장벽 최소화
2. **단일 계정 통합 관리** — 어느 로그인이든 동일 사용자로 연결
3. **iOS App Store 정책 준수** — Apple 로그인 필수 조건 충족
4. **GDPR/개인정보보호법 준수** — 최소 정보 수집·명시적 동의
5. **감성 서비스에 맞는 온보딩 UX** — 로그인이 서비스 첫인상을 해치지 않도록

---

## 🌍 소셜 로그인 프로바이더 선정

### Tier 1 · 필수 구현 (P0)

| 프로바이더 | 대상 지역 | 이유 |
|---|---|---|
| **Google** | 전 세계 | 가장 광범위한 사용자층. Android 기본 로그인 |
| **Apple** | 전 세계 (iOS 필수) | **iOS 앱 심사 통과를 위한 필수 조건** (다른 소셜 로그인을 제공하면 Apple도 반드시 제공해야 함) |
| **Kakao** | 대한민국 | 국내 사용자 필수. 국내 시장 점유율 최고 |
| **Naver** | 대한민국 | 국내 사용자 서브 옵션. 40대 이상 유족 세대에 익숙 |
| **이메일 + 비밀번호** | 전 세계 | 소셜 계정이 없거나 프라이버시를 원하는 사용자 |

### Tier 2 · 지역 확장 시 추가 (P1)

| 프로바이더 | 대상 지역 |
|---|---|
| **Facebook / Meta** | 미주, 유럽, 동남아 (특히 필리핀, 인도네시아) |
| **LINE** | 일본, 대만, 태국 (일본 진출 필수) |
| **X (Twitter)** | 미주, 일본 |
| **Microsoft** | 엔터프라이즈, 유럽 |

### Tier 3 · 특정 시장 진출 시 (P2)

| 프로바이더 | 대상 지역 |
|---|---|
| **WeChat / 微信** | 중국 본토 (필수, 다른 소셜 로그인 대부분 차단) |
| **QQ / 微博(Weibo)** | 중국 |
| **VKontakte (VK)** | 러시아, CIS |
| **Yahoo Japan ID** | 일본 |

**💡 추천 로드맵:**
- **Phase 1 (즉시)**: Google + Apple + Kakao + Naver + Email
- **Phase 2 (해외 진출 3개월 내)**: Facebook + LINE 추가
- **Phase 3 (지역별 확장)**: 필요 시 X, Microsoft, WeChat 추가

---

## 🏗️ 아키텍처 권장안

### A. 인증 방식 선택

#### 옵션 1 · 직접 구현 (SDK 직접 사용)
- **장점**: 완전한 제어, 데이터 소유권, 수수료 없음
- **단점**: 각 프로바이더 SDK 개별 관리, 유지보수 부담 큼
- **적합**: 스타트업 후반기, 사용자 데이터 완전 통제 필요

#### 옵션 2 · 인증 SaaS 활용 (권장) ⭐
- **Firebase Authentication**: Google 계열, 무료 tier 관대, 쉬운 설정
- **Auth0**: 엔터프라이즈급, 강력한 관리 대시보드
- **Supabase Auth**: 오픈소스, 자체 호스팅 가능, PostgreSQL 통합
- **AWS Cognito**: AWS 인프라 사용 시 유리
- **Clerk**: 개발자 경험 최고, 최신 UI 컴포넌트 기본 제공

**⭐ 추천: Firebase Authentication 또는 Supabase Auth**
- 이유: 초기 개발 속도 빠름, 문서화 우수, 요금 합리적, 국내 소셜(Kakao/Naver)은 커스텀 OAuth로 추가 가능

#### 옵션 3 · 하이브리드 (권장) ⭐⭐
- Firebase/Supabase로 Google, Apple, Facebook, Email 처리
- **Kakao, Naver, LINE, WeChat**은 각 SDK로 직접 구현 후 커스텀 토큰 발급
- 자체 백엔드에서 통합 세션 관리

### B. 통합 사용자 계정 관리

**핵심: 어떤 소셜로 로그인하든 동일 사용자로 인식**

```
사용자 A (email: hong@gmail.com)
├─ Google 로그인   → 최초 가입
├─ Kakao 로그인    → 나중에 연결
└─ Apple 로그인    → 나중에 연결

→ 모두 동일한 user_id로 통합
```

**DB 스키마 예시:**
```sql
-- 통합 사용자 테이블
CREATE TABLE users (
  id UUID PRIMARY KEY,
  email VARCHAR(255) UNIQUE,        -- 대표 이메일
  display_name VARCHAR(100),
  avatar_url TEXT,
  created_at TIMESTAMP,
  ...
);

-- 소셜 로그인 연결 테이블 (1:N)
CREATE TABLE user_social_accounts (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(20),              -- 'google' | 'apple' | 'kakao' | 'naver' | 'line' | ...
  provider_user_id VARCHAR(255),     -- 각 프로바이더 고유 ID
  provider_email VARCHAR(255),
  linked_at TIMESTAMP,
  UNIQUE(provider, provider_user_id)
);
```

**계정 병합 로직:**
- 같은 이메일이면 자동 병합 (사용자 동의 후)
- 이메일이 다르면 별도 계정 유지, 사용자가 수동 연결 옵션 제공
- 마이페이지에서 "연결된 계정" 관리 UI 제공

### C. 각 프로바이더별 필요 정보

| 프로바이더 | 필수 등록 | 얻는 정보 |
|---|---|---|
| **Google** | Google Cloud Console에서 OAuth Client ID 발급 | email, name, picture |
| **Apple** | Apple Developer Account (연 $99) + Sign in with Apple 활성화 | email(익명 가능), name (최초 1회만) |
| **Kakao** | Kakao Developers에서 앱 등록 + 검수 신청 | email, nickname, profile_image |
| **Naver** | Naver Developers에서 앱 등록 + 검수 신청 | email, name, profile_image |
| **Facebook** | Meta for Developers 앱 등록 + Business 인증 | email, name, picture |
| **LINE** | LINE Developers에서 채널 등록 | userId, displayName, pictureUrl |

**⚠️ 검수 필요 항목:**
- Kakao: 이메일 제공 동의는 **비즈 앱 검수** 필수
- Naver: 이메일 제공은 **필수 항목**이 아닌 **선택 항목**으로 신청해야 승인율 높음
- Apple: iOS 앱 심사 시 반드시 포함 확인
- Facebook: 이메일 권한은 별도 검수 필요

---

## 🎨 UX 디자인 요구사항

### A. 로그인 화면 레이아웃

**감성 서비스 특성상 로그인 화면이 차갑지 않도록:**

```
┌───────────────────────────────────────┐
│                                       │
│         (부드러운 히어로 이미지)       │
│         또는 촛불 은은한 배경          │
│                                       │
│           소중한 기억을                │
│           함께 간직하세요              │
│                                       │
│  ┌─────────────────────────────────┐  │
│  │  🟡  카카오로 시작하기          │  │  ← 국내 사용자 최상단
│  └─────────────────────────────────┘  │
│  ┌─────────────────────────────────┐  │
│  │  🟢  네이버로 시작하기          │  │
│  └─────────────────────────────────┘  │
│  ┌─────────────────────────────────┐  │
│  │  Ⓖ   Google로 시작하기          │  │
│  └─────────────────────────────────┘  │
│  ┌─────────────────────────────────┐  │
│  │       Apple로 시작하기          │  │  ← iOS는 최상단 표시 필수
│  └─────────────────────────────────┘  │
│                                       │
│      또는 이메일로 계속하기 →         │
│                                       │
│                                       │
│  이용약관 · 개인정보처리방침          │
└───────────────────────────────────────┘
```

### B. 로케일 자동 감지 및 순서 조정

**사용자 지역/언어 감지 후 최적 로그인을 상단에 배치:**

```js
// 브라우저/OS 언어 감지
const locale = navigator.language;  // 'ko-KR', 'en-US', 'ja-JP', ...

const providerOrder = {
  'ko': ['kakao', 'naver', 'google', 'apple'],
  'ja': ['line', 'yahoo', 'google', 'apple'],
  'zh-CN': ['wechat', 'qq', 'google', 'apple'],
  'default': ['google', 'apple', 'facebook', 'email']
};
```

**iOS 앱의 경우:**
- Apple 로그인이 다른 소셜 로그인과 **동등하거나 상위** 위치에 표시되어야 심사 통과
- 버튼 크기·색상·문구도 Apple 가이드라인 준수

### C. 각 버튼 브랜드 가이드라인 준수

**필수 준수 사항:**
- **Kakao**: 노란색(#FEE500) 배경, 카카오 로고, "카카오로 시작하기" 문구
- **Naver**: 초록색(#03C75A) 배경, 네이버 로고, "네이버로 시작하기" 문구
- **Google**: 흰색 또는 파란색 배경, Google G 로고, "Sign in with Google" 문구
- **Apple**: 검정 또는 흰색, Apple 로고, "Apple로 로그인" 문구 — Apple HIG 엄격 준수
- **Facebook**: 파란색(#1877F2) 배경, Facebook 로고
- **LINE**: 초록색(#06C755) 배경, LINE 로고

**주의**: 각 프로바이더의 브랜드 가이드라인을 위반하면 검수 반려 사유가 됨.

### D. 최초 로그인 후 온보딩

**첫 로그인 시 사용자에게 부드럽게 안내:**

1. **환영 인사** ("이루소에 오신 것을 환영합니다")
2. **닉네임/표시 이름 확인** (소셜에서 가져온 이름 편집 가능)
3. **알림 수신 동의** (선택)
4. **첫 추모관 만들기 / 방문하기 안내**

---

## 🔒 보안 및 컴플라이언스

### A. 필수 준수 사항

- **HTTPS 필수** — 모든 OAuth 콜백 URL
- **State 파라미터** — CSRF 공격 방지
- **PKCE (Proof Key for Code Exchange)** — 모바일 앱 필수
- **JWT 토큰** — Refresh Token 별도 저장, Access Token 짧게 (15-60분)
- **Secure/HttpOnly 쿠키** — 웹의 경우
- **Keychain / Encrypted SharedPreferences** — 모바일 토큰 저장

### B. 개인정보 최소 수집 원칙

- **필수**: 이메일 (계정 식별용)
- **선택**: 이름, 프로필 사진 (사용자 동의 후)
- **미수집**: 생년월일, 성별, 전화번호 (필요 시 별도 동의)

### C. 지역별 법규 준수

| 지역 | 법규 | 필수 사항 |
|---|---|---|
| **한국** | 개인정보보호법 | 이용약관·개인정보처리방침 명시 동의, 만 14세 미만 부모 동의 |
| **EU** | GDPR | 명시적 동의, 데이터 이동권, 삭제권(잊혀질 권리), DPO 지정 |
| **미국(캘리포니아)** | CCPA | 개인정보 판매 거부권, 데이터 접근권 |
| **일본** | APPI | 개인정보 취급 목적 명시, 국외 이전 동의 |
| **중국** | PIPL | 국내 서버 저장 원칙, 국외 이전 심사 |

### D. 계정 삭제/탈퇴

- 각 프로바이더에서 요구하는 **탈퇴 절차 준수**
- Apple: 앱에서 계정 삭제 기능 반드시 제공 (앱 심사 조건)
- Kakao: 개발자 콘솔에서 언링크 API 호출로 연결 해제
- 개인정보 완전 삭제 vs 익명화 옵션 제공 (추모관은 유지 필요할 수 있음)

---

## 🧪 QA / 테스트 체크리스트

### 기능 테스트
- [ ] 각 프로바이더로 신규 가입 정상 동작
- [ ] 각 프로바이더로 재로그인 정상 동작
- [ ] 동일 이메일 다른 프로바이더 → 계정 병합 동의 플로우
- [ ] 마이페이지에서 소셜 계정 연결/해제
- [ ] 이메일 회원가입/로그인 (비밀번호 재설정 포함)
- [ ] 로그아웃 후 세션 완전 종료
- [ ] Refresh Token 자동 갱신
- [ ] 계정 완전 삭제 (Apple 요구사항)

### 크로스 플랫폼 테스트
- [ ] iOS 앱 → 웹 로그인 동일 계정 확인
- [ ] Android 앱 → 웹 로그인 동일 계정 확인
- [ ] 웹에서 로그인 후 앱 실행 시 자동 로그인
- [ ] 앱에서 로그아웃 → 웹 세션 유지 여부 정책 결정

### 에러 케이스
- [ ] 프로바이더 서버 장애 시 폴백 UX
- [ ] 이메일 미제공 프로바이더 처리 (Apple 익명 이메일 등)
- [ ] 이미 연결된 프로바이더 재연결 시도
- [ ] 검수 미승인 상태에서의 개발/스테이징 처리
- [ ] 네트워크 오류 시 재시도 UX

### 지역 테스트
- [ ] VPN으로 각 지역 접속 시 로케일 감지 정상
- [ ] 언어별 UI 문구 표시
- [ ] 지역별 로그인 옵션 순서 변경 확인

---

## 📅 구현 일정 제안

| Phase | 기간 | 내용 |
|---|---|---|
| **Phase 0** | 1주 | 인증 아키텍처 결정 (Firebase/Supabase/자체), DB 스키마 설계, 각 프로바이더 개발자 계정 등록 |
| **Phase 1** | 2-3주 | Google, Apple, Kakao, Naver, Email 5개 구현 및 통합 계정 관리 |
| **Phase 2** | 2주 | 각 프로바이더 검수 신청 및 승인 (Kakao/Naver 비즈 앱, Apple 심사) |
| **Phase 3** | 1주 | UX 다듬기, 온보딩 플로우, 마이페이지 계정 관리 |
| **Phase 4** | 1주 | QA 및 버그 수정, 다국어 처리 |
| **Phase 5** | 2주 | Facebook, LINE 등 Tier 2 추가 (선택) |

**총 예상 기간: 6-8주 (Phase 1-4)**

---

## 🚀 우선순위 요약

| 항목 | 우선순위 | 사유 |
|---|---|---|
| Google + Apple 로그인 | **P0** | 글로벌 필수 + iOS 앱 심사 조건 |
| Kakao + Naver 로그인 | **P0** | 국내 사용자 진입 장벽 최소화 |
| 이메일 로그인 | **P0** | 소셜 계정 없는 사용자 대응 |
| 통합 계정 관리 (소셜 병합) | **P0** | 사용자 혼란 방지 |
| iOS Apple 로그인 필수 표시 | **P0** | 앱 스토어 심사 통과 |
| 다국어 로그인 UI | **P1** | 글로벌 서비스 필수 |
| Facebook, LINE | **P1** | 해외 진출 시 |
| GDPR/PIPL 컴플라이언스 | **P1** | 법적 리스크 예방 |
| 로케일별 로그인 순서 최적화 | **P2** | 진입 UX 개선 |
| WeChat 등 중국 프로바이더 | **P2** | 중국 진출 시 |

---

## 📎 참고 문서

- **Google**: https://developers.google.com/identity/sign-in
- **Apple**: https://developer.apple.com/sign-in-with-apple/
- **Kakao**: https://developers.kakao.com/docs/latest/ko/kakaologin/common
- **Naver**: https://developers.naver.com/docs/login/api/api.md
- **Facebook**: https://developers.facebook.com/docs/facebook-login
- **LINE**: https://developers.line.biz/en/docs/line-login/
- **Firebase Auth**: https://firebase.google.com/docs/auth
- **Supabase Auth**: https://supabase.com/docs/guides/auth
- **OAuth 2.0 보안 베스트 프랙티스**: https://datatracker.ietf.org/doc/html/rfc6819

---

## 💬 개발자에게 전달할 한 줄 요약

> **글로벌 서비스 확장을 위한 소셜 로그인 통합 요청. 필수(P0): Google, Apple, Kakao, Naver, Email 5종 — 특히 iOS 앱 심사 통과를 위해 Apple 로그인 필수 포함. 인증 백엔드는 Firebase Auth 또는 Supabase Auth 기반 하이브리드 구조 권장(Google/Apple/Facebook은 SaaS로, Kakao/Naver/LINE은 커스텀 OAuth). 동일 사용자가 여러 소셜로 로그인해도 하나의 통합 계정으로 연결되도록 계정 병합 로직 필수. UI는 로케일별로 로그인 순서 자동 정렬(한국은 Kakao 최상단, 일본은 LINE 최상단 등). 개인정보 최소 수집, GDPR/개인정보보호법 준수, Apple 요구사항인 계정 완전 삭제 기능도 반드시 포함해주세요.**
