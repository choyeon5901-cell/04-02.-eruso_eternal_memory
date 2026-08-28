# Web Platform UI Kit

eruso 사용자용 웹 플랫폼의 핵심 화면 8종 — 클릭으로 자유롭게 이동할 수 있는 풀 프로토타입입니다.

## 화면 구성
| 화면 | 파일 | 설명 |
|---|---|---|
| 메인 홈 | `ScreenHome.jsx` | 히어로 + 3 feature + 추모관 그리드 + CTA |
| 공개 추모관 목록 | `ScreenMemorials.jsx` | 검색 / 필터 / 4열 카드 |
| 공개 추모관 상세 | `ScreenMemorialDetail.jsx` | 영정 + 추모록 / 사진첩 / AI콘텐츠 / 삶의 이야기 |
| 템플릿 선택 | `ScreenTemplates.jsx` | 4가지 스타일 카드 (클래식/모던/가든/미니멀) |
| AI 콘텐츠 생성 | `ScreenAI.jsx` | Stepper + 3열(업로드/문구/스타일) |
| 추모 메시지 작성 | `ScreenMessage.jsx` | 촛불 보케 배경 + 글래스 카드 + 키워드 칩 |
| 추모관 대시보드 | `ScreenDashboard.jsx` | 히어로 + 6 탭 + 6 위젯 그리드 |
| 예약 / 부스 예약 | `ScreenReservation.jsx` | 캘린더 + 시간 + 부스 타입 |

## 공통 컴포넌트 (`EruShared.jsx`)
- `<ErusoNav>` 글래스 네비게이션 (현재 활성 탭 인디케이터)
- `<ErusoButton>` `kind="primary|navy|ghost|text"`
- `<ErusoCard>` 일반 / `glass` / `dark` 3가지 변형
- `<ErusoChip>` 키워드 칩 (active 상태)
- `<ErusoOverline>` 골드 컬러 작은 라벨
- `<ErusoGoldDivider>` 시그니처 골드 그라데이션 라인
- `<ErusoFooter>` 풋터

## 시작
`index.html`을 열면 모든 화면 간 이동 가능. localStorage에 현재 화면이 저장되어 새로고침에도 유지됩니다.
