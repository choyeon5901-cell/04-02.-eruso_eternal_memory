# 이루소 홈 레이아웃 템플릿 — 사용자 확장성 계약 (Round 6 확정)

## 보장
- 추모관마다 **홈 스타일을 선택·변경**할 수 있다.
- 새 스타일은 카탈로그에 **항목만 추가**하면 선택 UI에 노출된다 (`available: false` = 추가 예정).
- 사진·이름 데이터는 공유하고, **레이아웃(껍질)만** 바뀐다.
- 배경 템플릿(`templates.js`)과 **분리** — `home_layout` 전용.

## 카탈로그 (앱)
`eruso_app/src/data/homeLayouts.js`

| id | 상태 |
|---|---|
| yeongjeong | 기본 · 사용 |
| bugo | 사용 |
| binso | 사용 |
| hansik | 사용 |
| christian | 추가 예정 |
| lotus | 추가 예정 |

## 저장
- DB: `memorial_rooms.home_layout` (migration `016_home_layout.sql`)
- 앱: AsyncStorage 폴백 + `PUT /api/app/memorial/{id}` `{ home_layout }`
- 서버 미반영 시에도 로컬 선택은 유지

## 확장 체크리스트
1. `HOME_LAYOUTS`에 id/name/desc 추가
2. `MemorialHomePanel`에 렌더 분기 (또는 layouts/ 모듈)
3. 백엔드 `ALLOWED_HOME_LAYOUTS`에 id 추가
4. i18n `homeLayout.*` 키 추가
