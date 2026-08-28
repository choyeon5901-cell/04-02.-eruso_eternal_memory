# 제품 에디션 결정 (2026-08-04)

## 확정
- **기본 제품**: D(모뉴먼트) 톤 — `ACTIVE_PRODUCT_EDITION = monument`
- **영정·부고·빈소·한식**: **별도 버전** (`funeral` 에디션) — 기본 플로우에 섞지 않음

## 코드
- `eruso_app/src/config/productEdition.js` — 에디션 스위치
- `homeLayouts.js` — `edition` 필드로 카탈로그 분리
- 홈 탭: `homePresentations` (monument/gallery/cathedral)
- 상세 홈: 같은 monument 문법으로 이어짐

## funeral 버전 출시 시
1. `ACTIVE_PRODUCT_EDITION = "funeral"` 로 변경 (또는 빌드 프로파일별)
2. 영정 카탈로그만 선택 UI에 노출
3. 모뉴먼트 카탈로그는 해당 빌드에서 숨김
