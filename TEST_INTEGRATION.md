# eruso_eternal_memory 통합테스트 체크리스트

> 작성일: 2026-05-22  
> 백엔드: https://api.erum2026.co.kr (Python 3.10)  
> 프론트: http://localhost:3100

---

## 전제 확인

- [ ] 백엔드 포트 8200 리스닝 (Python 3.10)
- [ ] 프론트 포트 3100 리스닝
- [ ] MariaDB `eruso_eternal_memory` 접속 가능

```bash
# 백엔드 시작 (Python 3.10 고정)
start_backend.bat
# 또는
"C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8200

# 프론트 시작
cd frontend && npm start
```

---

## Phase 1 — 인증·계정

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 1-1 | 로그인 (admin) | `admin / Test1234` | 추모관 목록 또는 기본 추모관 이동 | ☐ |
| 1-2 | 로그인 (user01) | `user01 / User1234` | room 37/38/39 중 최근 방으로 이동 | ☐ |
| 1-3 | 기본 추모관 지정 | 추모관 목록 → ⭐ 클릭 | 다음 로그인 시 해당 방으로 바로 이동 | ☐ |
| 1-4 | 회원가입 | 새 계정 생성 | 추모관 없음 → 빈 목록 화면 | ☐ |
| 1-5 | 계정 찾기 | `/find-account` 페이지 | 에러 없이 폼 작동 | ☐ |

**테스트 계정**

| 계정 | 비밀번호 | 역할 | 비고 |
|---|---|---|---|
| `admin` | `Test1234` | admin | id=1 |
| `testuser` | `Test1234` | admin | id=10 |
| `user01` | `User1234` | user | id=11, room 37/38/39 보유 |

---

## Phase 2 — 추모관 기본 기능

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 2-1 | 추모관 생성 | 새 추모관 만들기 | DB row 추가, 목록 표시 | ☐ |
| 2-2 | 추모관 정보 수정 | 관리 탭 → 제목/사진 수정 후 저장 | 저장 후 반영 | ☐ |
| 2-3 | 공개 추모관 접근 | `/memorial/37/public` | AccessGate → 비밀번호 없으면 바로 입장 | ☐ |
| 2-4 | QR 코드 | 관리 탭 → QR 이미지 확인 | URL이 `123.215.44.172` (localhost 아님) | ☐ |
| 2-5 | 방문록 작성 | 공개 추모관 → 방문록 | 작성 후 목록 표시 | ☐ |
| 2-6 | 방문록 삭제 | 관리자 계정으로 삭제 | 목록에서 제거 | ☐ |

---

## Phase 3 — 배경음악 (BGM)

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 3-1 | BGM 업로드 | 관리 탭 → BGM 섹션 → mp3 선택 → 등록 | `/uploads/bgm/room_37/` 파일 생성 | ☐ |
| 3-2 | 자동재생 설정 | 자동재생 ON/OFF 저장 | `bgm_autoplay` DB 반영 | ☐ |
| 3-3 | 공개 추모관 자동재생 | `/memorial/37/public` 입장 | 화면 클릭 후 우하단 플레이어 표시, 음악 재생 | ☐ |
| 3-4 | 볼륨·뮤트 | 🔊/🔇 버튼 클릭 | 상태 토글 | ☐ |
| 3-5 | BGM 삭제 | 관리 탭 → 삭제 | 공개 추모관 플레이어 사라짐 | ☐ |

> 지원 포맷: mp3 / wav / ogg / m4a / aac / flac

---

## Phase 4 — AI 콘텐츠팩

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 4-1 | 콘텐츠팩 생성 | AI 콘텐츠팩 탭 → 추억 입력 → 생성 | GPT-4o-mini 카드/편지/유언 반환 | ☐ |
| 4-2 | 미리보기 | 미리보기 버튼 | 팝업 640×800 오픈 | ☐ |
| 4-3 | 저장(다운로드) | 저장 버튼 | 파일 강제 다운로드 | ☐ |
| 4-4 | 새로 작성 | 새로 작성 버튼 | confirm 후 초기화 | ☐ |

---

## Phase 5 — AI 음악 생성 (MusicGen) ⭐

> 최근 수정: `_random` NameError + `_seed` NameError 2건 수정 완료 (2026-05-22)

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 5-1 | 음악 생성 | AI 콘텐츠팩 탭 → 🎵 AI 음악 생성 (mood: formal, 20초) | `status: completed`, WAV URL 반환 | ☐ |
| 5-2 | 오디오 재생 | 생성 완료 후 ▶️ 버튼 | 브라우저에서 WAV 재생 | ☐ |
| 5-3 | 반복 생성 | 동일 설정 재생성 | 매번 다른 seed → 다른 음악 | ☐ |
| 5-4 | mood 변경 | warm / calm / bright / nature 각각 테스트 | 프롬프트 다르게 생성 | ☐ |

**API 직접 테스트**
```
POST https://api.erum2026.co.kr/api/assistive/musicgen/generate
  ?room_id=37&current_user_id=11&current_user_role=user
  &mood=formal&duration=20&model=small
```

---

## Phase 6 — AI 영상 (AI Video Asset)

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 6-1 | 영상 조회 | AI 영상 탭 → room 37 | asset id=2 (completed) 표시 | ☐ |
| 6-2 | 신규 생성 | 🎬 AI 추모 영상 생성 버튼 | `create-for-room` 호출 → processing 상태 | ☐ |
| 6-3 | 상태 새로고침 | 🔄 버튼 | 상태 폴링 정상 | ☐ |

---

## Phase 7 — 장례식장 검색 (공공데이터 API)

> ⚠️ 현재 API 승인 대기 중 (data.go.kr 서비스ID: 15122367, 1~3 영업일)

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 7-1 | API 상태 확인 | `GET /api/funeral-facilities/status` | `key_configured: true` | ☐ |
| 7-2 | 승인 전 검색 | `/funeral-facility` 페이지 → 검색 | ⚠️ 경고 배너 표시 (503 반환) | ☐ |
| 7-3 | 승인 후 — 시도 검색 | 시도=서울특별시 → 검색 | 시설 목록 카드 반환 | ☐ |
| 7-4 | 승인 후 — 키워드 검색 | q=삼성서울 | 해당 시설 카드 표시 | ☐ |
| 7-5 | 승인 후 — 공설 필터 | 공설 선택 → 검색 | 공설 시설만 반환 | ☐ |
| 7-6 | 캐시 초기화 | `DELETE /api/funeral-facilities/cache` | `{"ok": true}` | ☐ |

**승인 후 활성화 방법**
```
# .env에 이미 키 있음 — 승인되면 자동 동작
FUNERAL_API_KEY=82cd9b112753e9b76f0341f3f951b77ca413ffe19550c7c5a39e0f3413103356
```

---

## Phase 8 — 일정·위치

| # | 항목 | 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| 8-1 | 추모 일정 등록 | 일정 탭 → 새 일정 추가 | DB 저장, 캘린더 표시 | ☐ |
| 8-2 | 카카오 지도 | 위치·안내 탭 | 지도 렌더링 정상 | ☐ |
| 8-3 | 도움말 | `/help/:topicId` | 각 토픽 페이지 렌더링 | ☐ |

---

## 🔴 현재 알려진 실패 항목 (스킵 가능)

| 항목 | 이유 | 예상 해결 시점 |
|---|---|---|
| SadTalker 아바타 영상 실생성 | subprocess E2E 미완 | 추후 |
| Whisper STT | mock 상태 | 추후 |
| 장례식장 검색 실데이터 | 공공API 승인 대기 | 1~3 영업일 |
| coupang 상품등록 | returnCenterCode 미수령 | Wing 수령 후 |
| 구형 계정 (user2~dn5901) | AES256 → bcrypt 마이그레이션 미완 | 추후 |

---

## 최신 Git 커밋 (테스트 기준)

```
cf0f3a7  fix: MusicGen _seed NameError 수정
3286116  fix: _random NameError + 장례식장 검색 API 추가
32ace35  fix: BGM 섹션 조건 완화
cf76289  fix: MemorialRoomResponse bgm 필드 추가
cdea77e  feat: 추모관 배경음악(BGM) 등록 + 공개 추모관 자동재생
a23451e  add: start_backend.bat (Python 3.10 고정)
```
