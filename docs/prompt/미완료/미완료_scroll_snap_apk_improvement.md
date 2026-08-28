# APK 추모관 화면 · Scroll Snap 개선 프롬프트

## 🎯 현재 동작 → 개선 방향

| 구분 | 현재 (탭 이동) | 개선 후 (탭 + 스냅) |
|---|---|---|
| **트리거** | 특정 아이템 탭 시 프로그램적으로 스크롤 이동 | 탭 이동 + **손가락 스크롤 시에도 자석처럼 지정 위치에 스냅** |
| **위치 제어** | 개발자가 지정한 offset만 정확 | 모든 스크롤 종료 지점이 지정된 스냅 포인트로 정렬됨 |
| **UX 인상** | "이동한다" | "정돈된 공간을 훑는다" — 이루소 톤에 부합 |

---

## 🎯 Claude에게 넘길 프롬프트 (그대로 복사)

```text
[작업 대상]
이루소(eruso) 안드로이드 APK — 추모관 화면
현재 특정 요소를 탭하면 프로그램적으로 지정된 위치까지 스크롤이 이동하도록 구현되어 있습니다.
사용자의 손가락 스크롤(제스처) 시에도 지정된 위치로 부드럽게 안착하도록
Scroll Snap 기능을 추가로 도입해 주세요.

[요구사항]

1) 스크롤 스냅 동작
   - 추모관 화면 내 주요 섹션(예: 히어로 · 고인 정보 · 추모글 · 사진첩 · 방명록 · 예약 등)이
     각각 하나의 스냅 포인트(anchor)를 갖도록 지정
   - 사용자가 손가락으로 스와이프해 스크롤을 놓았을 때(scroll end),
     가장 가까운 스냅 포인트로 자석처럼 부드럽게 정렬
   - 기존 탭 → 지정 위치 이동 로직도 유지되어야 함
     (탭 이동과 스냅 이동이 서로 충돌하지 않게)

2) 애니메이션 품질
   - Duration: 320~420ms
   - Easing: cubic-bezier(0.22, 1, 0.36, 1) (ease-out-expo)
     ※ 튕김(bounce) 금지 — 추모 서비스 특성상 부적절
   - 페이스: 손을 뗀 순간 즉시 시작, 감속하며 안착
   - iOS의 rubber band 처럼 부드럽되, 흔들림/오버슛 없이 정확히 멈춤

3) 스냅 강도(Strictness)
   - "Mandatory"가 아닌 "Proximity" 방식 권장
     · Mandatory: 스크롤 끝날 때마다 무조건 스냅 → 짧은 섹션에서 답답함
     · Proximity: 가까울 때만 스냅 → 사용자가 원하면 중간에서도 멈출 수 있음
   - 각 섹션 상단(top) 기준 정렬 (start alignment)
   - 스냅 임계 거리: 화면 높이의 15~25% 이내일 때 스냅 발동

4) 기술 스택별 구현 지침
   
   [A. React Native 앱인 경우]
   - <ScrollView> 대신 <FlatList> 또는 <ScrollView pagingEnabled snapToOffsets>
     · snapToOffsets={sectionYPositions}
     · snapToAlignment="start"
     · decelerationRate="fast" (또는 0.9)
     · disableIntervalMomentum={false}
   - 각 섹션의 y position은 onLayout으로 미리 측정하여 배열로 저장
   - 탭 이동은 scrollViewRef.current.scrollTo({ y, animated: true })
   
   [B. 네이티브 안드로이드(Kotlin/Java)인 경우]
   - RecyclerView + SnapHelper 사용 (권장)
     · LinearSnapHelper (중앙 정렬)
     · PagerSnapHelper (한 화면 단위)
     · 또는 커스텀 SnapHelper로 start alignment 구현
   - NestedScrollView는 스냅 미지원 → 필요 시 RecyclerView로 전환
   - 탭 이동: smoothScrollToPosition() 또는 커스텀 LinearSmoothScroller로 
     duration/easing 조정
   
   [C. WebView 기반 하이브리드 앱인 경우]
   - CSS scroll-snap 사용:
     .memorial-scroll-container {
       scroll-snap-type: y proximity;
       overflow-y: scroll;
       scroll-behavior: smooth;
       height: 100vh;
       overscroll-behavior: contain;
     }
     .memorial-section {
       scroll-snap-align: start;
       scroll-snap-stop: normal;
       min-height: 100vh; /* 또는 섹션별 지정 높이 */
     }
   - 안드로이드 WebView에서 scroll-snap 지원 확인 (Chrome 69+)
   - -webkit- prefix 필요 없음 (Chromium 기반)
   - 탭 이동은 element.scrollIntoView({ behavior: 'smooth', block: 'start' })

5) 예외 처리
   - 키보드가 올라온 상태(입력 중)에서는 스냅 비활성화
   - 짧은 스와이프(플릭)로 다음 섹션 이동 시 부드럽게
   - 스냅 중 사용자가 다시 터치하면 즉시 중단
   - 접근성: 스크린 리더 사용자를 위해 스냅 애니메이션이 방해되지 않도록
     (TalkBack 활성 시 스냅 duration 짧게 또는 비활성)

6) 성능
   - 60fps 유지, jank 없이 렌더
   - 이미지가 많은 사진첩 섹션에서도 스냅이 지연되지 않도록
     (필요 시 offscreen 이미지는 placeholder → lazy load)
   - 메모리: 긴 목록은 가상화(virtualization) 유지

[제약사항 · DO NOT]
- 스냅으로 인해 사용자가 원치 않는 위치로 끌려가지 않게 (proximity 유지)
- Bouncy 애니메이션 금지 (Spring 감쇠비는 0.85 이상, 오버슛 없음)
- 스크롤 중 다른 애니메이션(예: 헤더 페이드) 프레임 드롭 없어야 함
- 스냅 위치를 하드코딩하지 말고, 각 섹션의 실제 위치를 동적으로 계산
- iOS 앱에도 동일하게 적용해야 하는 경우 별도 확인 (플랫폼 차이 있음)

[산출물]
- 수정된 파일 경로 + 코드 diff
- 스냅 포인트 목록 (섹션 이름 · anchor id · offset 계산 방식)
- 애니메이션 파라미터 표 (duration, easing, deceleration)
- 실기기 테스트 결과:
  · 저사양 기기(안드 8, Snapdragon 660급) 60fps 유지 여부
  · 짧은 섹션 / 긴 섹션에서 각각 스냅 자연스러움
  · 탭 이동과 스냅 이동의 충돌 없음
- 스냅 활성/비활성 토글 가능한 옵션 (설정 화면 또는 개발자 플래그)
```

---

## 📐 이루소 톤에 맞춘 스냅 애니메이션 값 (권장 프리셋)

```text
Duration        : 380ms
Easing          : cubic-bezier(0.22, 1, 0.36, 1)  // ease-out-expo
DecelerationRate: 0.92 (RN 기준)
Snap Alignment  : start (섹션 상단 정렬)
Snap Type       : proximity (강제 아님)
Snap Threshold  : 화면 높이의 20%
Overscroll      : contain (부모로 전파되지 않음)
Momentum Cutoff : 200 px/s 이하 시 즉시 스냅
```

**이유:**
- **380ms** — 220ms(빠름)은 급하고 500ms(느림)는 답답함, 추모 톤에 380ms가 딱
- **ease-out-expo** — 시작 빠르고 끝은 극도로 부드럽게 안착 (튕김 없음)
- **proximity** — mandatory는 짧은 섹션에서 답답. 사용자 의도 존중
- **start 정렬** — 각 섹션 헤더가 정확히 상단에 오도록

---

## 🔍 구현 전 확인해야 할 3가지

### 1. 현재 APK의 기술 스택
- **React Native**인지, **네이티브(Kotlin)**인지, **WebView 웹앱**인지에 따라 구현이 완전히 달라짐
- 앱 프로젝트를 열어 확인하거나 개발팀에 물어봐야 함

### 2. 스냅이 필요한 섹션이 몇 개인지
- 5~7개 정도가 이상적
- 10개 이상이면 스냅이 오히려 방해될 수 있음 → 대신 앵커 목차(TOC)와 병행 검토

### 3. 사용자가 스냅을 원할지 확인
- 스냅은 강제 정렬이라 UX 호불호가 있음
- 초기에는 **설정에서 켜고 끌 수 있는 옵션** 으로 제공하고 데이터 확인 후 기본값 결정 권장

---

## ⚠️ 자주 발생하는 문제 & 해결

| 문제 | 원인 | 해결 |
|---|---|---|
| **탭 이동 후 곧바로 스냅이 다시 발동해 다른 위치로 끌림** | 프로그램적 이동을 스크롤 종료로 감지 | 탭 이동 중에는 스냅 리스너 일시 비활성화 (200ms cooldown) |
| **짧은 섹션에서 답답함** | mandatory 스냅 | proximity로 변경, threshold 조정 |
| **스냅 애니메이션 중 렉** | 큰 이미지 렌더 | offscreen 이미지 lazy load, will-change: transform |
| **키보드 올라오면 스냅 위치 어긋남** | viewport 높이 변화 | isKeyboardVisible 상태 감지 시 스냅 비활성 |
| **iOS와 안드로이드 스냅 감각이 다름** | 플랫폼별 deceleration 기본값 차이 | Platform.select로 값 분기 |

---

## 💡 마지막 팁

프롬프트를 넘기실 때 **개발자에게 아래 3가지를 함께 알려주세요:**

1. **현재 스택** (RN / 네이티브 / WebView)
2. **스냅이 필요한 섹션 이름 목록** (예: 히어로, 고인 정보, 추모글, 사진첩, 방명록)
3. **탭 이동을 트리거하는 요소** (예: 상단 탭 바, 사이드 인덱스, 특정 버튼)

이 세 정보가 있으면 개발자가 프롬프트를 훨씬 정확하게 실행할 수 있습니다.

만약 이 프로젝트의 앱 소스코드가 있는 리포지토리를 알려주시면
제가 직접 확인해 스택별 정확한 코드 diff까지 만들어드릴 수 있어요.
