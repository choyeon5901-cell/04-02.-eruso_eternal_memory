# Mobile App UI Kit

방문객 / 유가족용 iOS 앱 UI Kit. 3개 핵심 화면을 iOS 26 프레임 안에 동시 표시하며, 각 디바이스 내부에서 탭으로 화면 이동이 가능합니다.

## 화면
- `MobileHome.jsx` — 홈 (히어로 + 4 빠른 액션 + 최근 추모관 + 부스 CTA)
- `MobileMessage.jsx` — 메시지 작성 (촛불 보케 + 글래스 시트 + 라벤더 키워드)
- `MobileMemorial.jsx` — 추모관 상세 (영정 + 통계 + 4 탭 + Floating CTA)

## 디바이스 프레임
`ios_frame.jsx` (Anthropic Designer 표준 starter)를 사용합니다 — IOSDevice / IOSStatusBar 컴포넌트로 다이내믹 아일랜드와 홈 인디케이터가 자동 렌더됩니다.
