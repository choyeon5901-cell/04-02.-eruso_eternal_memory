# 🔐 이루소 보안 마스터플랜 — 출시 준비 로드맵

## 📌 왜 지금 보안이 최우선인가

### 이 서비스가 특히 보안에 민감한 이유

| 리스크 축 | 이루소 서비스의 특성 |
|---|---|
| **감성 데이터** | 고인의 사진·영상·목소리·유족의 편지 등 **대체 불가능한 유일 자산** — 유출 시 회복 불가 |
| **개인정보** | 사망자 정보 + 유족 신원 + 소셜 관계망 = **민감정보 결합체** |
| **글로벌 서비스** | 한국·EU·미국·일본·중국 등 **다국적 법규 동시 준수 필요** |
| **AI 콘텐츠** | 얼굴·목소리 학습 데이터 = **딥페이크 악용 가능성** → 원본 유출 시 2차 피해 |
| **결제/유료화** | 향후 프리미엄 요금제 도입 시 PG 연동 → **PCI-DSS 준수 필요** |
| **커뮤니티 기능** | 추모 메시지·방명록 = **XSS·스팸·악성 링크 유입점** |

### 사고 발생 시 예상 피해

- **법적**: 개인정보보호법 최대 매출 3% 과징금, GDPR 최대 매출 4% 과징금
- **재무적**: 손해배상, 신뢰 회복 마케팅 비용, 사업 중단
- **정성적**: 유족의 상실감 위에 2차 트라우마 — **서비스 존폐 직결**

**결론: 사고 후 대응이 아닌 "사고 발생 자체를 막는 설계"가 필요.**

---

## 🎯 보안 프레임워크 · CIA + AAA

모든 보안 계획은 아래 6개 축으로 검토:

| 축 | 의미 | 이루소 예시 |
|---|---|---|
| **C**onfidentiality | 기밀성 | 고인 사진이 인증된 유족만 볼 수 있어야 |
| **I**ntegrity | 무결성 | 등록된 메시지가 임의로 변조되지 않아야 |
| **A**vailability | 가용성 | 기일 등 중요 시점에 서비스 다운 없어야 |
| **A**uthentication | 인증 | 로그인 사용자가 진짜 본인인지 |
| **A**uthorization | 인가 | 로그인 사용자가 해당 자원에 접근 권한 있는지 |
| **A**uditing | 감사 | 누가·언제·무엇을 했는지 추적 가능 |

---

## 📅 4단계 로드맵 (총 10주 · 우선순위 순)

```
Phase 1 (2주)  기반 · 어떤 것도 미룰 수 없는 최소 보안선
Phase 2 (3주)  인증·인가 · 로그인/권한/세션 시스템 재정비
Phase 3 (3주)  데이터 보호 · 암호화·백업·개인정보 보호
Phase 4 (2주)  운영 보안 · 모니터링·인시던트 대응 체계
                                        + 침투 테스트 · 취약점 진단
```

---

# ═══════════════════════════════════════════
# Phase 1 · 기반 보안 (2주) — P0 무조건 즉시
# ═══════════════════════════════════════════

## 1.1 통신 보안 (Transport Layer)

**요구사항:**
- [ ] **HTTPS 전 구간 강제** — HTTP 접근 시 자동 리다이렉트
- [ ] **HSTS 헤더** 활성화 (`max-age=31536000; includeSubDomains; preload`)
- [ ] **TLS 1.2 이상만 허용**, TLS 1.0/1.1 완전 차단
- [ ] **인증서 자동 갱신** (Let's Encrypt / AWS ACM)
- [ ] **Certificate Transparency 모니터링** — 무단 발급 감지

**검증:**
- SSL Labs 테스트: **A+ 등급** 획득 (`https://www.ssllabs.com/ssltest/`)
- Mozilla Observatory: **A 이상**

## 1.2 HTTP 보안 헤더 · CSP

**필수 헤더:**
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-{random}';
                         img-src 'self' https://cdn.erum.co.kr data:;
                         connect-src 'self' https://api.erum.co.kr;
                         frame-ancestors 'none';
                         upgrade-insecure-requests;

Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

**이유:**
- **CSP**: XSS 공격의 90% 차단 (외부 스크립트 로드 원천 차단)
- **X-Frame-Options**: 클릭재킹 방지 (다른 사이트가 이루소를 iframe으로 임베드 불가)
- **Referrer-Policy**: 외부 사이트로 이동 시 URL의 민감 정보 유출 방지

## 1.3 CORS 정책 정비

- [ ] `Access-Control-Allow-Origin: *` **절대 금지**
- [ ] 화이트리스트 도메인만 허용 (`erum2026.co.kr`, `app.erum2026.co.kr`)
- [ ] Credentialed 요청은 별도 엄격 관리
- [ ] Preflight OPTIONS 캐싱 적절히 설정

## 1.4 시크릿 관리

**절대 금지:**
- ❌ GitHub에 API 키 커밋
- ❌ 프론트엔드 코드에 서버 시크릿 노출
- ❌ 환경변수를 그대로 하드코딩
- ❌ 로그에 시크릿 출력

**필수 도입:**
- [ ] **Secret Manager** — AWS Secrets Manager / GCP Secret Manager / HashiCorp Vault
- [ ] **환경별 시크릿 분리** — dev / staging / prod
- [ ] **git-secrets** / **detect-secrets** 프리커밋 훅
- [ ] 이미 노출된 시크릿 **전수 조사 및 재발급**

**긴급 체크:**
```bash
# GitHub 저장소에서 시크릿 스캔
git log -p | grep -i 'api[_-]key\|secret\|password\|token'

# 커밋 히스토리에 노출된 시크릿 자동 탐지
docker run --rm -v $(pwd):/pwd trufflesecurity/trufflehog:latest \
  filesystem /pwd
```

## 1.5 의존성 취약점 관리

- [ ] **npm audit / yarn audit** CI에 통합 (critical 발견 시 빌드 실패)
- [ ] **Dependabot** 활성화 (자동 PR 생성)
- [ ] **Snyk** 또는 **Socket.dev** 도입 (실시간 취약점 모니터링)
- [ ] SBOM (Software Bill of Materials) 관리

## 1.6 기본 접근 통제

- [ ] 프로덕션 서버 SSH는 **VPN 또는 Bastion Host** 경유만 허용
- [ ] 관리자 콘솔은 **IP 화이트리스트 + 2FA**
- [ ] **root 계정 사용 금지**, sudo 감사 로그 활성화
- [ ] 개발자별 개별 계정 · 공용 계정 금지

---

# ═══════════════════════════════════════════
# Phase 2 · 인증·인가 (3주) — P0
# ═══════════════════════════════════════════

## 2.1 인증 시스템 재정비

**연관 문서**: [`social-login-integration.md`](./social-login-integration.md)

**세션 관리:**
- [ ] **Access Token 짧게** (15-60분) + **Refresh Token 별도** (7-30일)
- [ ] JWT 사용 시 서명 알고리즘 **RS256** (HS256 지양)
- [ ] Refresh Token은 **HttpOnly + Secure + SameSite=Strict 쿠키**
- [ ] 토큰 폐기 리스트 (Blocklist) 운영
- [ ] 동시 세션 개수 제한 (예: 사용자당 5개)

**비밀번호 정책:**
- [ ] 최소 **8자 이상 + 3종류 문자 조합** (또는 12자 이상 어느 조합이든)
- [ ] **HIBP (Have I Been Pwned) API** 연동 — 유출된 비밀번호 차단
- [ ] 해싱: **bcrypt (cost 12+)** 또는 **Argon2id** — MD5/SHA-1 절대 금지
- [ ] Salt 자동 생성 (bcrypt는 내장)

**로그인 보호:**
- [ ] **로그인 실패 5회 → 15분 잠금** (사용자별 + IP별)
- [ ] **비정상 로그인 알림** — 새 기기·새 지역 로그인 시 이메일 알림
- [ ] **CAPTCHA** — 실패 3회 후 hCaptcha/reCAPTCHA v3
- [ ] **2FA (선택 → 관리자는 필수)** — TOTP 앱 (Google Authenticator)

## 2.2 인가 (Authorization)

**RBAC (Role-Based Access Control):**

```
역할 정의:
├─ Super Admin        - 시스템 전체 관리
├─ Admin             - CS · 콘텐츠 관리
├─ Memorial Owner    - 자신의 추모관 소유자 (유족 대표)
├─ Memorial Editor   - 특정 추모관 편집 권한 (다른 가족 구성원)
├─ Memorial Viewer   - 특정 추모관 조회 권한 (친인척)
└─ Visitor          - 공개 추모관 익명 방문자
```

**필수 구현:**
- [ ] **모든 API 엔드포인트에 인가 체크** — 프론트 hide만으로 부족
- [ ] **IDOR 방지** — `/api/memorial/123` 요청 시 소유권 검증
- [ ] **역할 변경 감사 로그**
- [ ] **최소 권한 원칙** — 기본은 최소, 필요 시 추가 부여

**IDOR 취약점 예시 (반드시 방어):**
```
❌ GET /api/memorial/62/photos → 로그인만 확인, 소유권 미확인
   → 다른 유족 사진을 URL 조작으로 열람 가능

✅ GET /api/memorial/62/photos
   → user.id가 memorial_owners 테이블에 memorial_id=62로 등록됐는지 확인
```

## 2.3 세션 하이재킹 방지

- [ ] 로그인 시 세션 ID 재발급 (Session Fixation 방지)
- [ ] User-Agent + IP 지문 검증 (급격한 변경 시 재로그인 요구)
- [ ] 유휴 30분 후 자동 로그아웃 (민감 페이지)
- [ ] 로그아웃 시 서버 측 세션 완전 파기

---

# ═══════════════════════════════════════════
# Phase 3 · 데이터 보호 (3주) — P0
# ═══════════════════════════════════════════

## 3.1 저장 데이터 암호화 (Encryption at Rest)

**대상별 암호화 수준:**

| 데이터 | 암호화 방식 | 이유 |
|---|---|---|
| 비밀번호 | bcrypt/Argon2id 해싱 | 복호화 불필요 |
| 이메일·전화번호 | AES-256-GCM (컬럼 단위) | 검색은 hash 인덱스 별도 |
| 주민번호·결제정보 | **저장 자체 지양** — 부득이 시 KMS로 관리 | PCI-DSS 규정 |
| 고인 사진·영상 | S3/GCS 서버 측 암호화 (SSE-KMS) | 대용량 |
| DB 전체 | Transparent Data Encryption (TDE) | 디스크 유출 대비 |
| 백업 | 자체 KMS 키로 이중 암호화 | 백업 유출 대비 |

**키 관리:**
- [ ] **AWS KMS / GCP KMS / HashiCorp Vault** 도입
- [ ] 키 자동 로테이션 (연 1회)
- [ ] 키 접근 감사 로그
- [ ] 개발자는 프로덕션 키 접근 불가

## 3.2 개인정보 최소 수집·마스킹

**원칙:**
- 수집하지 않으면 유출도 없다 → **불필요한 정보 수집 금지**

**필수 조치:**
- [ ] 회원가입 시 **이메일만 필수**, 나머지 선택
- [ ] 로그·응답에 **개인정보 마스킹** (`hong***@gmail.com`, `010-****-1234`)
- [ ] 검색 인덱스에는 hash 값만 (원본 노출 금지)
- [ ] 프로필 사진 EXIF **GPS 정보 자동 제거**

**로그 안전 처리:**
```
❌ ERROR: Failed login for user: hong@gmail.com password: mypass123
✅ ERROR: Failed login for user: hong***@***.com password: [REDACTED]
```

## 3.3 파일 업로드 보안

**추모 사진·영상 업로드 = 최대 공격 표면**

- [ ] **파일 확장자 · MIME 타입 · 매직 넘버 3중 검증**
- [ ] **바이러스 스캔** — ClamAV 또는 AWS GuardDuty Malware Protection
- [ ] **이미지 재인코딩** — 업로드 즉시 ImageMagick으로 재저장 (숨겨진 payload 제거)
- [ ] **동영상 트랜스코딩** — FFmpeg로 재인코딩 (스크립트 제거)
- [ ] 업로드 파일은 **별도 도메인·별도 버킷** (예: `cdn.erum.co.kr`)
- [ ] 실행 권한 원천 차단 (`Content-Disposition: attachment` 또는 dedicated CDN)
- [ ] 파일 크기 제한 (사진 20MB, 영상 500MB)
- [ ] 업로드 rate limit (사용자당 시간당 100장)

**추모 서비스 특화 위험:**
- 딥페이크 학습 데이터로 악용 가능 → **워터마크 삽입** 검토
- AI 콘텐츠 생성 시 **원본 이미지 서버 임시 저장 최소화** (처리 후 즉시 삭제)

## 3.4 백업·복구 (Availability)

- [ ] **일일 자동 백업** — RPO 24시간 이내
- [ ] **3-2-1 백업 원칙**: 3개 사본, 2개 매체, 1개는 오프사이트
- [ ] 백업 데이터 **암호화 필수**
- [ ] **복구 훈련** — 분기 1회 실제 복구 테스트
- [ ] Point-in-Time Recovery (PITR) 활성화
- [ ] **삭제된 추모관은 30일 유예 기간** (실수 방지)

## 3.5 개인정보 라이프사이클

- [ ] **탈퇴 시 즉시 삭제** (또는 30일 유예)
- [ ] **삭제 vs 익명화 선택 옵션** — 추모관은 유족이 원하면 유지
- [ ] **비활성 계정 자동 알림** (1년 미접속 시)
- [ ] **개인정보 다운로드 (Portability)** — GDPR 요구사항
- [ ] **처리 이력 열람권** — 사용자가 자신의 데이터가 어떻게 쓰였는지 확인

---

# ═══════════════════════════════════════════
# Phase 4 · 운영 보안 (2주) — P1
# ═══════════════════════════════════════════

## 4.1 로깅·모니터링

**필수 로그:**
- [ ] 인증 이벤트 (로그인·로그아웃·실패)
- [ ] 인가 실패 (403 응답)
- [ ] 관리자 활동 전체
- [ ] 데이터 CUD (Create·Update·Delete) 감사 로그
- [ ] 결제 관련 모든 이벤트

**로그 원칙:**
- 최소 **1년 이상 보관** (법적 요구사항에 따라 연장)
- 로그 자체를 **변조 불가**하도록 (append-only 스토리지)
- **개인정보는 마스킹**된 상태로 저장

**SIEM 도입 (Security Information and Event Management):**
- 초기: **CloudWatch + Grafana + Loki** (합리적)
- 성장 후: **Datadog / Splunk / Elastic Security**

**이상 탐지 자동화:**
```
- 동일 IP에서 1분에 100회 이상 로그인 시도 → 자동 차단
- 새벽 3시 관리자 콘솔 접근 → Slack 알림
- 대량 데이터 다운로드 → 임원 승인 요구
- 500 에러 급증 → 자동 알림
```

## 4.2 방화벽·WAF

- [ ] **WAF (Web Application Firewall)** — AWS WAF / Cloudflare / Sucuri
- [ ] **OWASP Top 10 룰셋** 활성화
- [ ] **DDoS 방어** — Cloudflare / AWS Shield
- [ ] **Rate Limiting** — 사용자별 · IP별 · 엔드포인트별
- [ ] **Geo-blocking** — 접근 필요 없는 국가 차단 (선택)

## 4.3 API 보안

- [ ] **API Gateway** 도입 (인증·rate limit·로깅 중앙화)
- [ ] **API 버전 관리** (v1, v2 병행 지원)
- [ ] **Rate Limit** — 인증 사용자 분당 100회, 익명 분당 20회
- [ ] **Input Validation** — 모든 입력 스키마 검증 (Joi/Zod/Yup)
- [ ] **SQL Injection 방지** — 파라미터라이즈드 쿼리 강제, ORM 사용
- [ ] **XSS 방지** — 출력 escaping, DOMPurify 등

**GraphQL 사용 시 추가:**
- 쿼리 깊이 제한
- 쿼리 복잡도 제한
- 인트로스펙션 프로덕션 비활성화

## 4.4 인시던트 대응 체계

**Runbook 작성 필수:**
- [ ] **데이터 유출 시 대응 절차** (감지 → 격리 → 조사 → 통보 → 복구)
- [ ] **72시간 신고 의무** — GDPR / 국내 개인정보보호법
- [ ] **긴급 연락망** — CTO · 법무 · 홍보 · CSO
- [ ] **핫라인 및 상시 대응** — Sentry/PagerDuty
- [ ] **연 1회 이상 침해 대응 훈련 (Tabletop Exercise)**

**공식 채널:**
- [ ] `security@erum2026.co.kr` 개설 (보안 취약점 신고 수신)
- [ ] Security.txt 파일 (`/.well-known/security.txt`)
- [ ] 버그 바운티 프로그램 검토 (성장 후)

## 4.5 침투 테스트 · 취약점 진단

**출시 전 필수:**
- [ ] **자동 취약점 스캔** — OWASP ZAP / Burp Suite / Nikto
- [ ] **외부 침투 테스트 (Pentest)** — 전문 업체 의뢰 (약 500-2000만원)
- [ ] **소스코드 정적 분석 (SAST)** — SonarQube / Snyk Code / Semgrep
- [ ] **동적 분석 (DAST)** — OWASP ZAP 자동화
- [ ] **컨테이너 이미지 스캔** — Trivy / Grype

**정기 실시 (연 1-2회):**
- 침투 테스트
- 코드 리뷰
- 인프라 감사

## 4.6 서드파티 · 벤더 보안

- [ ] 사용 중인 모든 **SaaS 목록화** (Firebase, Supabase, Stripe, Sentry 등)
- [ ] 각 벤더 **SOC 2 / ISO 27001 인증 확인**
- [ ] **데이터 처리 계약 (DPA)** 체결
- [ ] 벤더 사고 발생 시 통지 조항 포함

---

## 🌍 지역별 법규 준수 체크

| 지역 | 법규 | 핵심 요구사항 | 위반 시 |
|---|---|---|---|
| **한국** | 개인정보보호법 | 개인정보처리방침 · 명시적 동의 · 개인정보 국외 이전 별도 동의 | 매출 3% 과징금 |
| **EU/EEA** | GDPR | DPO 지정 · 72시간 유출 신고 · 잊혀질 권리 · 데이터 이동권 | 매출 4% 또는 2천만유로 |
| **미국(캘리포니아)** | CCPA / CPRA | 개인정보 판매 거부권 · 데이터 접근·삭제권 | 침해당 최대 $7,500 |
| **일본** | APPI | 취급목적 명시 · 국외 이전 명시적 동의 | 벌금 · 명령 |
| **중국** | PIPL | **국내 서버 저장 원칙** · 국외 이전 심사 | 매출 5% 또는 5천만위안 |
| **브라질** | LGPD | GDPR과 유사 | 매출 2% 또는 5천만헤알 |

**공통 필수 문서:**
- [ ] 이용약관
- [ ] 개인정보처리방침 (지역별 별도 버전)
- [ ] 쿠키 정책
- [ ] 아동 개인정보 보호 정책 (만 14세 미만)

---

## 💰 예산 산정 (참고)

| 항목 | 초기 (1회) | 월 운영비 |
|---|---|---|
| SSL 인증서 | 무료 (Let's Encrypt) | 0 |
| WAF (Cloudflare Pro) | - | ~$20 |
| Secret Manager | - | ~$5-20 |
| Sentry (에러 모니터링) | - | ~$26 |
| KMS 키 관리 | - | ~$10-50 |
| SIEM (Datadog 시작 티어) | - | ~$100-500 |
| 침투 테스트 (외부) | 500-2000만원 | 연 1회 |
| 정적 분석 도구 (Snyk) | - | ~$52/개발자 |
| 보안 인증 (ISMS/ISO 27001) | 2000-8000만원 | 연 갱신비 |

**초기 최소 예산: 개발 비용 외 월 $150-300 (약 20-40만원)** + 침투 테스트 500만원

---

## 🎯 출시 전 최소 체크리스트 (30개 필수)

### 통신·헤더
- [ ] HTTPS 강제 + HSTS
- [ ] CSP 헤더 설정
- [ ] X-Frame-Options, X-Content-Type-Options 등 보안 헤더
- [ ] CORS 화이트리스트

### 인증·인가
- [ ] 비밀번호 bcrypt 해싱
- [ ] JWT + Refresh Token 분리
- [ ] 로그인 실패 잠금
- [ ] 관리자 2FA
- [ ] IDOR 방어 (모든 API 소유권 검증)
- [ ] 관리자 API IP 화이트리스트

### 데이터
- [ ] DB TDE 활성화
- [ ] 이메일·전화번호 컬럼 암호화
- [ ] S3 SSE 활성화
- [ ] 백업 자동화 + 암호화
- [ ] EXIF GPS 제거

### 파일 업로드
- [ ] MIME + 매직넘버 검증
- [ ] 이미지 재인코딩
- [ ] 바이러스 스캔
- [ ] 별도 CDN 도메인

### 시크릿
- [ ] Secret Manager 도입
- [ ] Git 히스토리에 시크릿 없음 확인
- [ ] Dependabot 활성화

### 로그·모니터링
- [ ] 인증 이벤트 로깅
- [ ] Sentry 등 에러 모니터링
- [ ] 이상 탐지 알림

### 법규
- [ ] 개인정보처리방침 (지역별)
- [ ] 이용약관
- [ ] 쿠키 동의
- [ ] 만 14세 미만 정책

### 사고 대응
- [ ] security@ 이메일
- [ ] 인시던트 Runbook
- [ ] 침해 신고 절차
- [ ] 백업 복구 훈련

### 진단
- [ ] SSL Labs A+ 획득
- [ ] OWASP ZAP 자동 스캔 통과
- [ ] 외부 침투 테스트 완료
- [ ] SBOM 관리

---

## 🚀 다음 실행 액션 (이번 주부터)

### Day 1-2 · 긴급 점검
1. **GitHub/Git 히스토리 시크릿 스캔** (`trufflehog`)
2. **npm audit / yarn audit** 실행 → critical 즉시 수정
3. **SSL Labs 테스트** → 현재 등급 확인
4. **개인정보처리방침 존재 여부 확인**

### Week 1 · Phase 1 착수
5. Secret Manager 도입 (AWS/GCP)
6. HTTPS·HSTS·CSP 헤더 적용
7. 관리자 계정 2FA 활성화
8. 백업 자동화 확인

### Week 2 · Phase 1 완료
9. WAF 도입 (Cloudflare 시작)
10. Sentry / 에러 모니터링 구축
11. Dependabot 활성화
12. security@ 이메일 개설

### Week 3+ · Phase 2 시작
13. 인증 시스템 재정비 (연관 문서 참고)
14. RBAC 설계 및 구현
15. 모든 API 인가 체크 감사

---

## 📎 연관 문서 및 참고

**프로젝트 내 문서:**
- [`social-login-integration.md`](./social-login-integration.md) — 소셜 로그인 통합 (Phase 2 연계)
- [`fix-memorial-name-display.md`](./fix-memorial-name-display.md) — 필드 매핑 이슈
- [`fix-portrait-upload-popup.md`](./fix-portrait-upload-popup.md) — 유효성 검사 이슈
- [`fix-web-memorial-video-playback.md`](./fix-web-memorial-video-playback.md) — 앱/웹 스키마 통일

**외부 참고:**
- **OWASP Top 10**: https://owasp.org/www-project-top-ten/
- **OWASP ASVS** (Application Security Verification Standard): https://owasp.org/www-project-application-security-verification-standard/
- **NIST Cybersecurity Framework**: https://www.nist.gov/cyberframework
- **한국 KISA 보안 가이드**: https://www.kisa.or.kr/
- **CIS Benchmarks**: https://www.cisecurity.org/cis-benchmarks

**추천 도서:**
- 『Web Application Hacker's Handbook』
- 『Real-World Cryptography』
- 『Zero Trust Networks』

---

## 💬 개발자·경영진에게 전달할 한 줄 요약

> **글로벌 추모 서비스 출시 전 보안 최우선 대응 필요. 4단계 로드맵(기반 → 인증인가 → 데이터보호 → 운영보안) 10주 계획. 이번 주 즉시 착수해야 할 4가지: (1) Git 시크릿 스캔, (2) HTTPS·HSTS·CSP 헤더, (3) 관리자 2FA, (4) 개인정보처리방침 재검토. 이 서비스는 감성 데이터 + 개인정보 + AI 딥페이크 리스크가 결합되어 있어 사고 시 회복 불가 — "사고 발생 후 대응"이 아닌 "사고 발생 자체를 막는 설계" 필수. 예산은 초기 침투 테스트 500만원 + 월 운영비 30만원 수준. 출시 전 30개 체크리스트 전수 통과와 외부 침투 테스트 필수 조건입니다.**
