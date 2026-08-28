# 시설공단 키오스크 테스트 가이드

> 프로젝트: `04-02. eruso_eternal_memory` (키오스크 전용)  
> 백엔드 포트: **8200** / 프론트 포트: **3200**

---

## STEP 1. MySQL DB 생성

```sql
CREATE DATABASE eruso_kiosk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

> MySQL에 접속 후 실행. 기존 `eruso_eternal_memory` DB와 동일한 서버 사용.

---

## STEP 2. 백엔드 테이블 마이그레이션

```powershell
Set-Location "C:\GitHub\04-02. eruso_eternal_memory\backend"
C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe create_tables.py
```

---

## STEP 3. 백엔드 실행 (포트 8200)

```powershell
Set-Location "C:\GitHub\04-02. eruso_eternal_memory\backend"
C:\Users\user\AppData\Local\Programs\Python\Python310\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8200 --reload
```

- API 문서 확인: https://api.erum2026.co.kr/docs
- 신규 엔드포인트: `GET /api/memorial-rooms/public`

---

## STEP 4. 프론트엔드 실행 (포트 3200)

```powershell
Set-Location "C:\GitHub\04-02. eruso_eternal_memory\frontend"
$env:CI = "false"
& "C:\Program Files\nodejs\npm.cmd" start
```

---

## STEP 5. 키오스크 화면 접속 URL

| URL | 설명 |
|-----|------|
| http://localhost:3200/kiosk | 🏠 키오스크 홈 (메인) |
| http://localhost:3200/kiosk/location | 🏛️ 봉안당 위치 안내 |
| http://localhost:3200/kiosk/memorial | 🕯️ 디지털 추모관 열람 |
| http://localhost:3200/kiosk/ai-content | 🤖 AI 추모 콘텐츠 생성 |
| http://localhost:3200/kiosk/facility-info | 📋 시설 안내 |

---

## STEP 6. 체크리스트

### 🏠 홈 화면 (`/kiosk`)
- [●] 진입 시 TTS 음성 안내 자동 재생
- [●] 날짜·시간 실시간 표시
- [●] 4개 메뉴 타일 클릭 → 각 서브 페이지 이동 + TTS
- [ ] 하단 타임아웃 바 카운트다운 (5분)
- [ ] 🎤 버튼 클릭 → 음성 인식 활성화 (빨간 pulse 애니메이션)
- [ ] "봉안" / "추모" / "시설" / "AI" 발화 → 자동 페이지 이동

### 🏛️ 봉안당 위치 안내 (`/kiosk/location`)
- [●] 진입 시 TTS 안내 재생
- [●] "서울" 입력 → 서울추모공원 검색 결과 표시
- [●] 시설 선택 → 봉안함 위치 카드 + 층수/번호 TTS 안내
- [ ] 🔊 다시 듣기 버튼 동작
- [ ] 🔍 다시 검색 버튼 → 검색 초기화
- [ ] ← 홈으로 버튼 → `/kiosk` 이동

### 🕯️ 디지털 추모관 열람 (`/kiosk/memorial`)
- [ ] 진입 시 공개 추모관 목록 자동 로드 (`/api/memorial-rooms/public`)
- [ ] 성함 검색 동작
- [ ] 추모관 카드 클릭 → `/memorial/:id/view` 이동
- [ ] 페이지네이션 (6개 초과 시)
- [ ] ← 홈으로 버튼 동작

### 🤖 AI 추모 콘텐츠 생성 (`/kiosk/ai-content`)
- [ ] 다크 배경 + 상단 홈 버튼 표시
- [ ] AIContentPage 컴포넌트 정상 렌더링
- [ ] ← 홈으로 버튼 동작

### 📋 시설 안내 (`/kiosk/facility-info`)
- [ ] 진입 시 TTS 안내 재생
- [ ] 6개 카드 표시 (주차·교통·편의·연락처·운영시간·이용절차)
- [ ] 카드 터치 → 해당 내용 TTS 음성 재생
- [ ] ← 홈으로 버튼 동작

---

## 주의사항

| 항목 | 내용 |
|------|------|
| **브라우저** | Chrome 권장 (TTS/STT Web Speech API 지원) |
| **마이크** | 음성 인식 사용 시 브라우저 마이크 권한 허용 필요 |
| **포트 충돌** | 04-01 (8200/3100)과 동시 실행 가능 |
| **DB** | `eruso_kiosk` 별도 생성 필요 (STEP 1) |
| **API fallback** | 봉안당 검색 API 실패 시 mock 데이터 자동 표시 |

---

## 신규 파일 목록

```
frontend/src/kiosk.css                         ← 키오스크 전용 스타일
frontend/src/pages/KioskHomePage.js            ← 홈 (TTS+STT+타임아웃)
frontend/src/pages/KioskLocationPage.js        ← 봉안당 위치 안내
frontend/src/pages/KioskMemorialPage.js        ← 공개 추모관 열람
frontend/src/pages/KioskFacilityInfoPage.js    ← 시설 안내
frontend/src/pages/KioskAiContentPage.js       ← AI 콘텐츠 래퍼
```

수정된 파일:

```
frontend/.env                                  ← PORT=3200, REACT_APP_KIOSK_MODE=true
frontend/src/App.js                            ← /kiosk/* 라우트 5개 추가
backend/.env                                   ← 포트 8200, DB eruso_kiosk
backend/app/api/memorial_room.py               ← /public GET 엔드포인트 추가
```
