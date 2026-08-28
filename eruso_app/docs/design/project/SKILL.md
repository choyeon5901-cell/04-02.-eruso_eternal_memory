---
name: eruso-design
description: eruso (eternal memory) — AI 기반 초개인화 디지털 추모 서비스 플랫폼의 디자인 시스템. 감성적 미니멀리즘, 네이비/골드/크림 팔레트, 글래스모피즘 카드, Pretendard 한글 타이포, Phosphor 아이콘.
user-invocable: true
---

# eruso Design System — Quick Reference

> "eternal memory · 영원의 기억" — 디지털 추모 서비스 플랫폼 디자인 시스템

## 파일 맵
- `colors_and_type.css` — 모든 디자인 토큰 (CSS 변수) + `.eruso-btn`, `.eruso-card`, `.eruso-glass` 기본 클래스
- `README.md` — 브랜드/콘텐츠/비주얼/아이코노그래피 전체 가이드
- `fonts/PretendardVariable.woff2` — 메인 폰트 (가변)
- `assets/` — 로고(3종), 배경 사진 2장, 흰 국화, 4종 템플릿 이미지
- `preview/` — 디자인 시스템 카드 (Type / Colors / Spacing / Components / Brand)
- `ui_kits/web` — 웹 플랫폼 (메인 사용자용, 7개 화면)
- `ui_kits/mobile` — 모바일 앱 (iOS 프레임)
- `ui_kits/admin` — 관리자 패널
- `ui_kits/public` — 공개 추모관 페이지

## 핵심 색상 토큰
```
--eruso-navy-700 : #304D73  (Primary)
--eruso-navy-900 : #1F3556  (Deep, hero)
--eruso-gold-600 : #C7A65B  (CTA / 강조)
--eruso-lavender-500 : #A68EC7  (영적 / 칩 활성)
--eruso-sage-500 : #8BA888  (가든)
--eruso-cream-50 : #FAF8F5  (따뜻한 BG)
--eruso-fog      : #E8EDF2  (쿨 BG)
--eruso-ink-900  : #1F2937  (본문 텍스트)
```

## 톤 규칙
- 모든 안내문은 **경어 (~합니다 / ~해 주세요)**
- 일반 이모지 ❌ (😊🎉) — 추모 맥락 부적합
- 명령형 ❌ ("확인하세요" → "확인해 주세요")
- 자간 `-0.011em`, 줄간격 `1.65`

## 시그니처 모티프
1. **글래스모피즘 카드** — `rgba(255,255,255,0.78)` + `backdrop-blur(20px)` + inset 하이라이트
2. **골드 그라데이션 디바이더** — `linear-gradient(90deg, transparent, #C7A65B, transparent)` 1px
3. **네이비 히어로 그라데이션** — `135deg, #1F3556 → #2C4A6B`
4. **부드러운 다단계 그림자** — 그림자는 항상 *옅고 깊게*. 강한 box-shadow 금지
5. **둥근 라운드 16px** 기본 — 카드 모두 통일
6. **Phosphor 아이콘** — 이모지 대신 항상 이 아이콘셋

## 절대 하면 안 되는 것
- 보라/마젠타 그라데이션 (AI 슬랍 톤)
- 일반 이모지로 시각 신호 표현
- 강한 컬러풀 일러스트 (꽃 외)
- "최고", "최강", "혁신적" 같은 과장 카피
- 슬픔을 가리려는 밝은 톤 — 깊이를 존중할 것

## CTA 카피 예시
- `메시지 남기기` · `추모하러 가기` · `사진 올리기` · `AI로 만들기` · `예약하기`
- ❌ `시작하기` · `GO!` · `클릭`

## 사용 시작
```html
<link rel="stylesheet" href="colors_and_type.css">
<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css">
<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/light/style.css">
<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/style.css">
```
