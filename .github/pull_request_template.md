## 🎯 화면 / 작업 범위
- [ ] R-2-? (예: R-2-1 LoginScreen)
- 대상 화면: <Screen>
- 시안 ref: <MobileHome.jsx / MobileMemorial.jsx / 시나리오 C 등>
- 시안 캡처 링크: <URL>

## 🧱 비주얼 6요소 체크리스트 (G1)
6요소 모두 ✅ 가 아니면 머지 불가. 부분 점수 없음.
- [ ] 1. navy 3-stop LinearGradient — `[C.navy900, C.navy800, C.navy700]` / `var(--eruso-gradient-navy)`
- [ ] 2. 보케 오버레이 — opacity 0.18, hero 전면
- [ ] 3. 글래스 카드 — `C.glassSheet` / `var(--eruso-surface-glass)` + shadow
- [ ] 4. gold600 액센트 — `C.gold600` / `var(--eruso-gold-600)`
- [ ] 5. cream 톤 — `C.cream50` / `var(--eruso-cream-50)`
- [ ] 6. v0.2 타이포 위계 — h1/h2 → bodyLg → body → caption

## 📸 캡처 (G2)

### S1 모바일 (실기기 SM_F721N)
- 캡처: <!-- image -->

### S2 웹 사용자 (데스크탑)
- URL: `erum2026.co.kr/<path>`
- 캡처: <!-- image -->

### S3 웹 관리자 (데스크탑)
- URL: `erum2026.co.kr/admin` 또는 `/admin-login`
- 캡처: <!-- image -->
- N/A 사유 (해당 시, 디자인 오너 사전 승인 필수):

## 🗂 백업 확인 (G3)
- [ ] `<Screen>.old.js` 존재
- 백업 경로:

## 🛡 자동화 가드 (G4)
- [ ] `scripts/ci/grep-hex-guard.sh` 통과 (HEX/rgba/family 직접 호출 0건)
- 예외 등록(있다면): `.ds-exempt.yml` 라인:

## 🔒 비즈니스 로직 diff (G5)
- [ ] 로직 변경 없음 (diff 0)
- 변경 사유 (있다면):
- 보존 확인: `appLogin` / `notifyAuthChange` / `navigation` / `REL_OPTIONS` / `MOOD_CHIPS`

## 🔗 시안 링크 (G6)
- v0.2 시안: https://www.genspark.ai/api/files/s/j1kkpoYD
- 추가 ref:

## 🔁 3-Surface 동시 제출 (G7a/b/c)
- [ ] G7a. S1 모바일 — 6요소 100% + 실기기 캡처
- [ ] G7b. S2 웹 사용자 — 6요소 100% + 데스크탑 캡처
- [ ] G7c. S3 웹 관리자 — 6요소 100% + 캡처 (또는 디자인 오너 사전 승인 N/A)
- N/A 승인 기록 (승인자 / 사유):

> ⚠️ G7a~c 중 하나라도 누락/미승인 N/A 시 머지 거부.

## 🧭 토큰 매핑 표
| 영역 | 디자인값 | S1 모바일 토큰 | S2/S3 웹 CSS 변수 |
|------|----------|---------------|------------------|
| Hero 배경 | navy 3-stop | `[C.navy900, C.navy800, C.navy700]` | `var(--eruso-gradient-navy)` |
| 글래스 카드 | rgba 0.78 | `C.glassSheet` + `...SH.glass` | `var(--eruso-surface-glass)` |
| CTA | gold600 | `C.gold600` | `var(--eruso-gold-600)` |
| Divider | fg2 | `C.fg2` | `var(--eruso-fg2)` |
| | | | |

## 📝 비고
-
