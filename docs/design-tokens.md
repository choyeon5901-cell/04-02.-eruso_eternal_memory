# eruso Design Tokens — Single Source of Truth
**버전**: v0.2 (2026-06-30)  
**원본**: `docs/design/2026-06-29_design_handoff_eruso_platform_v0.2/`

> **관리자(S3) 레이아웃·컴포넌트·화면 UX**는 토큰과 별도 SoT: [admin-ui-ux-spec.md](./admin-ui-ux-spec.md)

---

## 원칙

- S1(모바일) / S2(웹 사용자) / S3(웹 관리자) 동일 토큰 공유
- 토큰 추가/변경 시 3-Surface 동시 갱신 (같은 PR)
- HEX 하드코딩 0건 목표 — tokens 경유 필수

---

## 토큰 대조표

| 토큰 이름 | S1 모바일 (alias) | S2/S3 웹 CSS 변수 | 값 |
|-----------|-------------------|-------------------|----|
| **Navy 900** | `C.navy900` | `var(--eruso-navy-900)` | `#1F3556` |
| **Navy 800** | `C.navy800` | `var(--eruso-navy-800)` | `#243F66` |
| **Navy 700** | `C.navy700` | `var(--eruso-navy-700)` | `#304D73` |
| **Gold 600** | `C.gold600` | `var(--eruso-gold-600)` | `#C7A65B` |
| **Cream 50** | `C.cream50` | `var(--eruso-cream-50)` | `#FAF8F5` |
| **Cream 100** | `C.cream100` | `var(--eruso-cream-100)` | `#F5F1E8` |
| **Ink 900** | `C.ink900` | `var(--eruso-ink-900)` | `#1F2937` |
| **Ink 400** | `C.ink400` | `var(--eruso-ink-400)` | `#9CA3AF` |
| **Glass Sheet** | `C.glassSheet` | `var(--eruso-surface-glass)` | `rgba(255,255,255,0.78)` |
| **Glass Border** | `C.glassBorder` | `var(--eruso-glass-border)` | `rgba(199,166,91,0.25)` |
| **FG2 (divider)** | `C.fg2` | `var(--eruso-fg2)` | `#9CA3AF` |
| **Hero Gradient** | `[C.navy900, C.navy800, C.navy700]` | `var(--eruso-gradient-navy)` | 3-stop navy |
| **Shadow Glass** | `...SH.glass` | `var(--eruso-shadow-glass)` | `0 8px 24px rgba(31,53,86,0.12)` |
| **Shadow Gold** | `...SH.gold` | `var(--eruso-shadow-gold)` | `0 4px 16px rgba(199,166,91,0.28)` |
| **Radius Card** | `R.card` | `var(--eruso-radius-card)` | `16px` |
| **Radius Button** | `R.button` | `var(--eruso-radius-button)` | `16px` |
| **Radius Input** | `R.input` | `var(--eruso-radius-input)` | `12px` |

---

## 파일 위치

| Surface | 파일 | 설명 |
|---------|------|------|
| S1 모바일 | `eruso_app/src/theme/colors.js` | CommonJS Colors 객체 |
| S1 모바일 | `eruso_app/src/theme/tokens.js` | Colors + Spacing + Radius + Shadows + Typography |
| S2/S3 웹 | `frontend/src/theme.css` | CSS 변수 (`:root`) |
| S2/S3 웹 | `frontend/src/App.css` | 전역 컴포넌트 스타일 |

---

## 6요소 체크리스트 (화면당 필수)

| # | 요소 | S1 구현 방법 | S2/S3 구현 방법 |
|---|------|-------------|----------------|
| 1 | navy 3-stop LinearGradient | `<LinearGradient colors={[C.navy900, C.navy800, C.navy700]}>` | `background: var(--eruso-gradient-navy)` |
| 2 | 보케 오버레이 opacity 0.18 | `<ImageBackground source={BOKEH} style={{opacity:0.18}}>` | `background-image: url(/assets/bokeh); opacity: 0.18` |
| 3 | 글래스 카드 rgba+blur | `backgroundColor: C.glassSheet, ...SH.glass` | `background: var(--eruso-surface-glass); backdrop-filter: blur(24px); box-shadow: var(--eruso-shadow-glass)` |
| 4 | gold600 액센트 | `backgroundColor: C.gold600` | `background-color: var(--eruso-gold-600)` |
| 5 | cream 톤 | `backgroundColor: C.cream50` | `background-color: var(--eruso-cream-50)` |
| 6 | v0.2 타이포 위계 | `...Typography.h1/h2, bodyLg, body, caption` | `.eruso-h1, .eruso-body-lg, .eruso-body, .eruso-caption` |

---

## 동기화 책임

- **모바일 토큰 추가/변경** → 같은 PR에 theme.css CSS 변수 갱신 필수
- **웹 CSS 변수 추가/변경** → 같은 PR에 colors.js + tokens.js 갱신 필수
- **PR 머지 게이트 G4**: DS Guard CI (`scripts/ci/grep-hex-guard.sh`) 통과

---

## 금지 패턴

```css
/* ❌ HEX 하드코딩 */
background: #1F3556;
color: rgba(255, 255, 255, 0.78);

/* ✅ 토큰 참조 */
background: var(--eruso-navy-900);
background: var(--eruso-surface-glass);
```

```js
// ❌ S1 모바일
backgroundColor: "#1F3556"
fontFamily: Typography.family.serif

// ✅ S1 모바일
import _Colors from "../theme/colors"; const C = _Colors;
backgroundColor: C.navy900
...Typography.h1  // fontSize + fontWeight + lineHeight
```
