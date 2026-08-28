# MVP_v1.01 (동의어: MVP_1.01)

| 항목 | 값 |
|---|---|
| 버전 | **MVP_v1.01** / **MVP_1.01** |
| Git 태그 | `MVP_v1.01`, `MVP_1.01` (동일 커밋) |
| 이전 기준선 | [MVP_v1.0](./MVP_v1.0.md) |
| 기준 브랜치 | `release/v0.2-migration` |
| 기록 목적 | *「MVP_v1.01으로 롤백」* / *「MVP_1.01으로 롤백」* |
| 비고 | 날짜 기준 아님. **현재 권장 기준선** |

---

## 한 줄 요약

MVP_v1.0 + **모바일 LTE/5G 로그인 Network Error 완화** + **영정 작은 틀 크기 조절**.

---

## MVP_v1.0 대비 추가·변경

### 모바일 데이터(LTE/5G) 접속
- 원인: 페이지(`erum2026.co.kr`)와 API(`api.erum2026.co.kr`) 교차 도메인 시 모바일망에서 실패 → axios `Network Error`
- 조치: 웹에서는 런타임에 **same-origin `/api`** 사용 (`config.js` `resolveApiBaseUrl`)
  - `erum2026.co.kr` / `www` / LAN / localhost → `/api` (nginx·setupProxy)
  - Capacitor/ionic/file → 절대 URL 유지
- 로그인 오류 UI: `Network Error` 영문 노출 버그 수정 → 한국어 안내
- 소셜 콜백·관리자 토큰 검증도 동일 `API_BASE_URL` 사용
- `.env.example`에 same-origin 정책 주석

### 영정사진 (작은 틀)
- nested 모드에서 **상하좌우·모서리 리사이즈** (3:4, 중심 고정)
- covering(크게 보기)에서는 핸들 숨김
- 액자형·풍경형 공통 (`MemorialPublicView.js`)

### MVP_v1.0에서 이어받은 것
- FREE 만료 후 쓰기 잠금, 고인 영상 포털·리사이즈·재생 유지, 영정 가장자리 이동, 로그인 ID 중복확인 등 → [MVP_v1.0.md](./MVP_v1.0.md) 참고

---

## 주요 파일

| 영역 | 경로 |
|---|---|
| API base 런타임 | `frontend/src/config.js` |
| 로그인 네트워크 안내 | `frontend/src/pages/LoginPage.js` |
| 영정 리사이즈·공개관 UX | `frontend/src/pages/MemorialPublicView.js` |
| 소셜 콜백 | `frontend/src/pages/SocialCallbackPage.js` |
| 관리자 가드 | `frontend/src/components/ProtectedAdminRoute.js` |

---

## 커밋 제외 (의도)

- `*.env` 실값, logs, debug-audio, gradle lock, `__pycache__` 등

---

## 롤백

```bash
git fetch --tags
git switch -c restore/MVP_v1.01 MVP_v1.01
```

이전으로 되돌리려면: `MVP_v1.0` / `MVP_1.0`
